create schema hs_ops_monitor;
revoke all on schema hs_ops_monitor from public,anon,authenticated,service_role;
create table hs_ops_monitor.readers(user_id uuid primary key references auth.users(id) on delete cascade);
alter table hs_ops_monitor.readers enable row level security;
revoke all on hs_ops_monitor.readers from public,anon,authenticated,service_role;

create function public.hs_worker_overview() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select from hs_ops_monitor.readers where user_id=auth.uid()) then
   raise exception 'Restricted' using errcode='42501';
 end if;
 return (
 with z as materialized (
   select 7 q,id,revision,company_id,state,changed,due,attempts from atlas_v7.tasks
   union all select 8,id,revision,company_id,state,changed,due,attempts from atlas_v8.tasks
 ), work as materialized (
   select 'zal' worker,'Queue '||q lane,case when revision is null then 'Headlines' else 'Job descriptions' end kind,
   case when state='draft' then 'done' when state='leased' and due>now() then 'active'
    when state='ready' and due<=now() and attempts<3 then 'ready'
    when state='stale' then 'stale' else 'review' end status,
   case when state='draft' then changed end finished
   from z
   union all
   select 'jordan','Trials',case when personal then 'Personalised trials' else 'General trials' end,
   case when result is not null then 'done' when lease>now() then 'active'
    when e.ends is null or e.ends<current_date then 'stale'
    when attempts>=3 then 'review' else 'ready' end,finished
   from network_pilot.trials t left join hydra_ai_pilot.plan_events e using(key)
   union all
   select 'jordan','Members','Opt-in requests',
   case when result is not null then 'done' when expires_at<=now() then 'stale'
    when lease_until>now() then 'active' when attempts>=3 or consent_version is distinct from 'jordan-v1'
    or not exists(select from network_pilot.member_gate where enabled) then 'review'
    else 'ready' end,reviewed_at from network_pilot.member_requests
 ), counts as (
  select worker,lane,kind,status,count(*) n from work group by 1,2,3,4
 ), hourly as (
  select worker,floor(extract(epoch from (now()-finished))/3600)::int ago,count(*) n
  from work where status='done' and finished>now()-interval '24 hours' and finished<=now() group by 1,2
 ), recent as (
  select id,q,revision,company_id,changed,state from z
  where state='draft' or (state='leased' and due>now())
  order by (state='leased') desc,changed desc limit 7
 ), details as (
  select r.q,r.changed,r.state,case when r.state='draft' then left(case when r.q=7 then (select result->>'model' from atlas_v7.tasks where id=r.id) else (select result->>'model' from atlas_v8.tasks where id=r.id) end,60) end model,left(c.name,90) employer,
   case when r.revision is null then 'Company headline' else left(v.title,110) end title
  from recent r left join career_feed.job_versions v on v.revision=r.revision
  left join public.jobs j on j.id=v.job_id left join public.companies c on c.id=coalesce(j.company_id,r.company_id)
 )
 select jsonb_build_object('at',now(),
 'counts',coalesce((select jsonb_agg(counts) from counts),'[]'),
 'hours',coalesce((select jsonb_agg(hourly) from hourly),'[]'),
 'recent',coalesce((select jsonb_agg(details order by (state='leased') desc,changed desc) from details),'[]'),
 'paired',exists(select from network_pilot.device where enabled and expires>now()),
 'gate',exists(select from network_pilot.member_gate where enabled),
 'lastJordan',(select max(finished) from work where worker='jordan' and status='done'),
 'reports',(select count(*) from network_pilot.reports_v22),
 'lastReport',(select max(recorded) from network_pilot.reports_v22),
 'lastZal',(select max(finished) from work where worker='zal' and status='done'))
 );
end $$;
revoke all on function public.hs_worker_overview() from public,anon,authenticated,service_role;
grant execute on function public.hs_worker_overview() to authenticated;
