-- Record zero selections without inventing jobs, companies or closure evidence.
create table hs_guard.zero_selections(
 source_id uuid not null, provider text not null, board_token text not null,
 observed_at timestamptz not null, listed integer not null check(listed between 0 and 4999),
 origin text not null check(origin in ('collector','diagnostic')),
 primary key(source_id,observed_at)
);
alter table hs_guard.zero_selections enable row level security;
revoke all on hs_guard.zero_selections from public,anon,authenticated,service_role;

-- Only enabled, verified and explicitly regional sources can record a clean miss.
-- Use observation time, so a delayed upload cannot overwrite a later successful save.
create function public.hs_guard_zero_selections(p_rows jsonb) returns integer
language plpgsql security definer set search_path=pg_catalog as $fn$
declare inserted integer;
begin
 if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows)>500
 then raise exception 'Invalid coverage batch'; end if;
 insert into hs_guard.zero_selections(source_id,provider,board_token,observed_at,listed,origin)
 select s.id,s.provider,s.board_token,x.checked,x.listed,'collector'
 from jsonb_to_recordset(p_rows) x(id uuid, provider text, token text, checked timestamptz, listed integer)
 join public.collector_sources s on s.id=x.id and s.provider=x.provider and s.board_token=x.token
 where s.enabled and s.validation_status='verified' and s.region_filter='oc_la'
 and s.provider in ('greenhouse','lever','ashby')
 and x.checked between now()-interval '2 hours' and now()+interval '2 minutes'
 and x.listed>=0 and x.listed<least(5000,s.max_jobs)
 on conflict do nothing;
 get diagnostics inserted=row_count;
 return inserted;
end $fn$;
revoke all on function public.hs_guard_zero_selections(jsonb) from public,anon,authenticated;
grant execute on function public.hs_guard_zero_selections(jsonb) to service_role;

create view hs_guard.coverage with (security_invoker=true) as
select b.source_id,s.employer_name,b.provider,b.success last_save,z.observed_at last_zero,
 z.listed,z.origin,
 case
 when greatest(b.success,z.observed_at) is null or greatest(b.success,z.observed_at)<now()-interval '9 hours' then 'gap'
 when b.newest>greatest(b.success,z.observed_at) and b.newest<now()-interval '2 hours' then 'gap'
 when b.success is not null and (z.observed_at is null or b.success>=z.observed_at) then 'saved'
 when z.listed=0 then 'empty_board'
 else 'no_local_matches' end as outcome
from hs_guard.boards b join public.collector_sources s on s.id=b.source_id
left join lateral (
 select observed_at,listed,origin from hs_guard.zero_selections
 where source_id=s.id and provider=s.provider and board_token=s.board_token and s.region_filter='oc_la'
 order by observed_at desc limit 1
) z on true;
revoke all on hs_guard.coverage from public,anon,authenticated,service_role;

-- Only substitute the coverage metric. Keep the original collector heartbeat,
-- closure evidence, queue planner and verifier fallback independent.
CREATE OR REPLACE FUNCTION hs_guard.sweep()
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
AS $function$
declare report jsonb;
begin
 if not pg_try_advisory_xact_lock(784018069) then return null; end if;
 -- Bounded catch-up, including out-of-order commits. Existing jobs and leases are read-only.
 with batch as materialized (
  select v.revision,v.job_id,hs_guard.fingerprint(v.title,v.location,v.description) as digest
  from career_feed.job_versions v where not exists(select from hs_guard.inputs i where i.revision=v.revision)
  order by v.revision limit 500
 ), ranked as (
  select *,min(revision) over(partition by job_id,digest) as first_in_batch from batch
 )
 insert into hs_guard.inputs(revision,job_id,digest,canonical)
 select b.revision,b.job_id,b.digest,coalesce((select min(i.canonical) from hs_guard.inputs i
 where i.job_id=b.job_id and i.digest=b.digest),b.first_in_batch) from ranked b on conflict do nothing;

 with prior as (select distinct on(job_id) job_id,phase,last_seen from hs_guard.transitions order by job_id,logged desc),
 latest as (select distinct on(job_id) * from hs_guard.watch order by job_id,phase),
 changes as (
 select w.job_id,w.phase,w.last_seen_at,w.misses from latest w left join prior p using(job_id)
 where (p.phase,p.last_seen) is distinct from (w.phase,w.last_seen_at)
 union all
 select j.id,'reobserved',j.last_seen_at,0 from prior p join public.jobs j on j.id=p.job_id
 where j.is_active and j.last_seen_at>p.last_seen and p.phase<>'reobserved'
 and not exists(select from latest w where w.job_id=p.job_id)
 )
 insert into hs_guard.transitions(job_id,phase,last_seen,misses) select * from changes on conflict do nothing;

 select jsonb_build_object(
 'last_success', (select max(finished_at) from public.collector_runs where status='success'),
 'missing_heartbeat',not exists(select from public.collector_runs where status='success' and finished_at>now()-interval '9 hours'),
 'coverage_gaps',(select count(*) from hs_guard.coverage where outcome='gap'),
 'coverage',(select jsonb_object_agg(outcome,n) from (select outcome,count(*) n from hs_guard.coverage group by outcome) counts),
 'failed_24h',(select count(*) from public.collector_runs where status='failed' and started_at>now()-interval '24 hours'),
 'workday_cooling',(select count(*) from public.workday_daily_state where status='http_429' and next_attempt>now()),
 'older_24h',(select count(*) from public.jobs where is_active and last_seen_at<now()-interval '24 hours'),
 'watch',(select jsonb_object_agg(phase,n) from (select phase,count(*) n from hs_guard.watch group by phase) t),
 'unindexed',(select count(*) from career_feed.job_versions v where not exists(select from hs_guard.inputs i where i.revision=v.revision)),
 'equivalent',(select count(*) from hs_guard.inputs where canonical<>revision),
 'pending',(select jsonb_object_agg(reason,n) from (select reason,count(*) n from hs_guard.pending group by reason) t),
 'stuck_runs',(select count(*) from public.collector_runs where status='running' and started_at between now()-interval '24 hours' and now()-interval '2 hours'),
 'missed_workday',(select count(*) from public.workday_daily_state where next_attempt<now()-interval '26 hours'),
 'db_bytes',pg_database_size(current_database()),
 'history_bytes',pg_total_relation_size('collector_history.observations')+pg_total_relation_size('collector_history.states'),
 'versions_bytes',pg_total_relation_size('career_feed.job_versions')
 ) into report;
 insert into hs_guard.health(summary) values(report) on conflict do nothing;
 return report;
end $function$
;
revoke all on function hs_guard.sweep() from public,anon,authenticated,service_role;
