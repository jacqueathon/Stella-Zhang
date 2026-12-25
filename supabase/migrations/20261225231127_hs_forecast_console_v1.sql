-- Separate opt-in operator grant. Read access alone cannot start a stage.
create table hs_ops_monitor.forecast_operators(
 user_id uuid primary key references hs_ops_monitor.readers(user_id) on delete cascade
);
create table hs_ops_monitor.forecast_actions(
 id bigint generated always as identity primary key,
 started timestamptz not null default clock_timestamp(), actor uuid not null,
 step text not null, status text not null, detail text not null
);
alter table hs_ops_monitor.forecast_operators enable row level security;
alter table hs_ops_monitor.forecast_actions enable row level security;
revoke all on hs_ops_monitor.forecast_operators, hs_ops_monitor.forecast_actions from public,anon,authenticated,service_role;

create function public.hs_forecast_console() returns jsonb
language plpgsql stable security definer set search_path='' set jit=off as $$
declare
 anchor date:=date_trunc('quarter',now() at time zone 'America/Los_Angeles')::date;
begin
 if not exists(select from hs_ops_monitor.readers where user_id=auth.uid()) then
   raise exception 'Restricted' using errcode='42501';
 end if;
 return (
 with evidence as materialized (
  select e.employer,e.provider,e.reported,e.category,date_trunc('quarter',e.reported::timestamp)::date q
  from atlas_auto.evidence e join atlas_top.targets t on t.name=e.employer
 ), by_q as (
  select employer,q,sum(n) ads,count(*) filter(where n>=2) breadth from
  (select employer,q,category,count(*) n from evidence where q<anchor group by 1,2,3) z group by 1,2
 ), spans as (
  select t.name,g.q,b.ads,p.ads staged,
    (b.ads is distinct from p.ads or b.breadth is distinct from p.breadth) as changed
  from atlas_top.targets t cross join lateral
   (select (anchor-make_interval(months=>3*i))::date q from generate_series(1,4) i) g
  left join by_q b on b.employer=t.name and b.q=g.q
  left join atlas_auto.panel p on p.employer=t.name and p.q=g.q and p.active
 ), companies as (
  select c.*,
   (select jsonb_agg(jsonb_build_object('q',s.q,'ads',s.ads,'staged',s.staged,'changed',s.changed) order by s.q)
     from spans s where s.name=c.name) periods,
   (select coalesce(jsonb_object_agg(provider,n),'{}') from
    (select provider,count(*) n from evidence where employer=c.name group by 1) a) sources,
   (select coalesce(jsonb_object_agg(source,n),'{}') from
    (select source,count(*) n from atlas_top.posts where employer=c.name group by 1) a) archives,
   (select max(reported) from evidence where employer=c.name) last_eligible
  from atlas_top.coverage c
 ), schedules as materialized (
  select s.step,j.jobid,j.active,j.schedule,
    (select status from cron.job_run_details where jobid=j.jobid order by start_time desc limit 1) last_status
  from (values ('index','atlas-top-index-v1'),('fetch','atlas-top-fetch-v1'),
     ('parse','atlas-top-parse-v1'),('forecast','atlas-auto-daily-v1')) s(step,jobname)
  left join cron.job j using(jobname)
 ), events as (
  select r.start_time started,s.step,r.status,'Scheduled' as origin,
    case when r.status='failed' then case
      when r.return_message ilike '%timeout%' then 'Time limit reached'
      when r.return_message ilike '%Missing history%' then 'No eligible historical evidence'
      when r.return_message ilike '%target count%' then 'Employer registry size changed'
      else 'Review this run in Supabase Cron' end
    else null end detail
  from schedules s join cron.job_run_details r using(jobid)
  union all select started,step,status,'Manual',detail from hs_ops_monitor.forecast_actions
  union all select requested,'fetch','failed',provider,state from atlas_top.files
    where state not in ('pending','done','waiting') and requested is not null
 ), files as (
  select provider,state,count(*) n,max(requested) requested,
   count(*) filter(where attempts>=3 and state not in ('waiting','done')) exhausted,
   count(*) filter(where state not in ('done','waiting') and attempts<3 and
     (requested is null or requested<now()-interval '1 day')) eligible
  from atlas_top.files group by 1,2
 )
 select jsonb_build_object(
 'checked',now(),'anchor',anchor,'operator',exists(select from hs_ops_monitor.forecast_operators where user_id=auth.uid()),
 'companies',(select jsonb_agg(companies order by name) from companies),
 'files',coalesce((select jsonb_agg(files order by provider,state) from files),'[]'),
 'storage_blocked',pg_database_size(current_database())>360000000,
 'cooldown',(select max(requested)+interval '24 hours' from atlas_top.files where state in ('http-403','http-429') and requested>now()-interval '24 hours'),
 'schedules',(select jsonb_agg(schedules) from schedules),
 'events',coalesce((select jsonb_agg(e order by started desc) from (select * from events order by started desc limit 30) e),'[]'),
 'refreshed',(select refreshed from atlas_auto.latest where id),
 'outlook',public.atlas_top_outlook_v1())
 );
end $$;
revoke all on function public.hs_forecast_console() from public,anon,authenticated,service_role;
grant execute on function public.hs_forecast_console() to authenticated;

create function public.hs_run_forecast_stage(p_step text) returns jsonb
language plpgsql security definer set search_path='' set jit=off set lock_timeout='2s' as $$
declare
 actor_id uuid:=auth.uid(); msg text; outcome text:='succeeded'; n bigint; requested_id bigint; parsed_state text;
begin
 if not exists(select from hs_ops_monitor.readers r join hs_ops_monitor.forecast_operators o using(user_id)
    where r.user_id=actor_id) then raise exception 'Restricted' using errcode='42501'; end if;
 if p_step is null or p_step not in ('index','fetch','parse','forecast') then raise exception 'Unknown stage'; end if;
 if not pg_try_advisory_xact_lock(hashtext('hs_ops_forecast_action'))
  or exists(select from hs_ops_monitor.forecast_actions where step=p_step and started>now()-interval '5 minutes')
  or exists(select from cron.job_run_details r join cron.job j using(jobid)
    where j.jobname in ('atlas-top-index-v1','atlas-top-fetch-v1','atlas-top-parse-v1','atlas-auto-daily-v1')
    and r.status in ('starting','running','connecting','sending') and r.start_time>now()-interval '10 minutes')
 then return jsonb_build_object('status','busy','detail','Stage recently requested or pipeline busy. Check activity before retrying.'); end if;
 begin
   case p_step
   when 'index' then
     perform atlas_top.refresh_sources(); msg:='Source index updated';
   when 'fetch' then
     n:=atlas_top.next_file();
     if n is null then outcome:='skipped'; msg:='No eligible file or collection limit active';
     else msg:='One file requested. Parsing runs separately.'; end if;
   when 'parse' then
     if not exists(select from atlas_top.files where state='waiting') then
       outcome:='skipped'; msg:='No file awaiting processing';
     else
       select request_id into requested_id from atlas_top.files where state='waiting' limit 1;
       n:=atlas_top.harvest();
       select state into parsed_state from atlas_top.files where request_id=requested_id limit 1;
       if exists(select from atlas_top.files where state='waiting') then
         outcome:='skipped'; msg:='Waiting for download response';
       elsif parsed_state is distinct from 'done' then outcome:='failed'; msg:='File was not processed. Check source status.';
       else msg:='File processed. Matches recorded: '||coalesce(n,0)::text; end if;
     end if;
   when 'forecast' then
     n:=atlas_auto.refresh();
     if not exists(select from atlas_auto.latest where refreshed=now()) then
       outcome:='skipped'; msg:='A forecast refresh is already running';
     else msg:=n::text||' quarterly estimates returned'; end if;
   end case;
 exception when others then
   outcome:='failed';
   msg:=case when sqlerrm like '%Missing history%' then 'No eligible history'
    when sqlerrm like '%Unexpected target count%' then 'Employer registry size changed'
    when sqlstate='55P03' then 'Database busy. Retry later.'
    else 'Stage rolled back. Review database logs ('||sqlstate||').' end;
 end;
 insert into hs_ops_monitor.forecast_actions(actor,step,status,detail) values(actor_id,p_step,outcome,msg);
 return jsonb_build_object('status',outcome,'detail',msg);
end $$;
revoke all on function public.hs_run_forecast_stage(text) from public,anon,authenticated,service_role;
grant execute on function public.hs_run_forecast_stage(text) to authenticated;
notify pgrst,'reload schema';
