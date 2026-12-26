-- Aggregate imports require an independently authorised export. No licensed text, credentials or AI access.
create table hs_vault.licensed_counts(
 employer text references atlas_top.targets(name), quarter_start date,
 postings integer not null check(postings>=0), scope text not null check(length(scope) between 2 and 160),
 export_ref text not null check(length(export_ref) between 1 and 150),
 imported timestamptz default now(), primary key(employer,quarter_start,scope,export_ref),
 check(quarter_start>=date '2022-01-01' and quarter_start=date_trunc('quarter',quarter_start::timestamp)::date)
);
alter table hs_vault.licensed_counts enable row level security;
revoke all on hs_vault.licensed_counts from public,anon,authenticated,service_role;
create function hs_vault.totals() returns jsonb language sql stable set search_path=pg_catalog set jit=off as $$
 with years as (select generate_series(2022,2026) y),
 dated as (select extract(year from reported)::int y,count(*) n,count(distinct employer) firms
 from hs_vault.distinct_ads join atlas_top.targets t on name=employer group by 1),
 leads as (select extract(year from observed)::int y,count(*) filter(where provider='github') n,
 count(*) filter(where provider in ('commoncrawl','wayback')) pages
 from hs_vault.leads l join hs_vault.requests r on r.id=l.request_id group by 1),
 tasks as (select provider,status,count(*) n from hs_vault.requests group by 1,2),
 signals as (select provider,count(*) n from hs_vault.signals group by 1),
 datasets as (select split_part(source,'/',1) provider,count(*) n from hs_vault.history group by 1)
 select jsonb_build_object(
 'years',(select jsonb_agg(jsonb_build_object('year',y,'dated',coalesce(d.n,0),'employers',coalesce(d.firms,0),'references',coalesce(l.n,0),'pages',coalesce(l.pages,0)) order by y) from years left join dated d using(y) left join leads l using(y)),
 'tasks',(select jsonb_agg(t order by provider,status) from tasks t),
 'saved',(select count(*) from hs_vault.editions),
 'last',(select max(started) from hs_vault.runs),
 'signals',(select jsonb_object_agg(provider,n) from signals),
 'datasets',(select jsonb_object_agg(provider,n) from datasets),
 'lightcast',(select count(*) from hs_vault.licensed_counts),
 'space',pg_database_size(current_database()),
 'recent_failures',(select count(*) from cron.job_run_details r join cron.job j using(jobid)
 where j.jobname like 'vault-%' and r.start_time>now()-interval '24 hours' and r.status='failed')
 )
$$;
revoke all on function hs_vault.totals() from public,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION public.hs_forecast_console()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET jit TO 'off'
AS $function$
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
   (select jsonb_agg(jsonb_build_object('q',m.q,'ads',m.n) order by m.q)
    from (select q,count(*) n from evidence where employer=c.name
     and q>=make_date(extract(year from anchor)::int-2,1,1) and q<=anchor group by q) m) history,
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
 'archive_recovery',hs_vault.totals(),'checked',now(),'anchor',anchor,'operator',exists(select from hs_ops_monitor.forecast_operators where user_id=auth.uid()),
 'companies',(select jsonb_agg(companies order by name) from companies),
 'files',coalesce((select jsonb_agg(files order by provider,state) from files),'[]'),
 'storage_blocked',pg_database_size(current_database())>360000000,
 'cooldown',(select max(requested)+interval '24 hours' from atlas_top.files where state in ('http-403','http-429') and requested>now()-interval '24 hours'),
 'schedules',(select jsonb_agg(schedules) from schedules),
 'events',coalesce((select jsonb_agg(e order by started desc) from (select * from events order by started desc limit 30) e),'[]'),
 'refreshed',(select refreshed from atlas_auto.latest where id),
 'outlook',public.atlas_top_outlook_v1())
 );
end $function$
;
