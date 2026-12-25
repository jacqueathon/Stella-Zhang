-- Private, additive sidecar. No foreign keys, triggers or writes on production tables.
create schema hs_guard;
revoke all on schema hs_guard from public, anon, authenticated, service_role;

create table hs_guard.inputs(
 revision bigint primary key, job_id uuid not null, digest bytea not null,
 canonical bigint not null, recorded timestamptz not null default now());
create index guard_equivalent on hs_guard.inputs(job_id,digest,revision);
create table hs_guard.probes(
 source_id uuid not null, checked timestamptz not null default now(),
 outcome text not null, size integer not null, retry_at timestamptz not null,
 primary key(source_id,checked));
create table hs_guard.evidence(
 job_id uuid not null, checked timestamptz not null default now(),
 last_seen timestamptz not null, present boolean not null,
 primary key(job_id,checked));
create table hs_guard.transitions(
 job_id uuid not null, logged timestamptz not null default now(), phase text not null,
 last_seen timestamptz not null, misses integer not null, primary key(job_id,logged));
create table hs_guard.health(
 checked timestamptz primary key default now(), summary jsonb not null);
alter table hs_guard.inputs enable row level security;
alter table hs_guard.probes enable row level security;
alter table hs_guard.evidence enable row level security;
alter table hs_guard.transitions enable row level security;
alter table hs_guard.health enable row level security;

-- Retain all wording, numbers, negatives, title and location. Fold only whitespace.
create function hs_guard.fingerprint(t text,l text,d text) returns bytea language sql immutable
set search_path=pg_catalog as $$
 select sha256(convert_to(jsonb_build_array(t,l,btrim(regexp_replace(d,'[[:space:]]+',' ','g')))::text,'UTF8'))
$$;

-- A candidate is a reference, never a second description or a task on an active queue.
create view hs_guard.pending with (security_invoker=true) as
select i.job_id,i.revision,i.canonical,
 case when i.revision<>i.canonical then 'review_equivalent' else 'new_input' end as reason
from hs_guard.inputs i join career_feed.job_versions v using(revision,job_id)
join public.jobs j on j.id=i.job_id
where j.is_active and j.description=v.raw_description and v.analysis is null
 and v.lease is null and v.attempts<4 and (v.retry_after is null or v.retry_after<=now())
 and v.title is not distinct from j.title and v.location is not distinct from j.location
 and length(v.description)>0
 and not exists(select from career_feed.job_versions n where n.job_id=i.job_id and n.revision>i.revision)
 and not exists(select from atlas_v7.tasks a where a.ref='job:'||i.revision)
 and not exists(select from atlas_v8.tasks a where a.ref='job:'||i.revision);

-- Count only recent consecutive reconciled scans. Unknown, partial or collapsed
-- boards block a closure signal. No assumption that a missing run means zero jobs.
create view hs_guard.boards with (security_invoker=true) as
with recent as (
 select r.*,row_number() over(partition by company_id,source_type order by started_at desc) as seq
 from public.collector_runs r where started_at>now()-interval '48 hours'
), counts as (
 select o.run_id,count(distinct o.job_id) as n from collector_history.observations o
 join recent r on r.id=o.run_id and r.seq<=3 group by 1
), verified as (
 select s.id as source_id,c.id as company_id,s.board_token,s.provider,
 max(r.finished_at) filter(where r.status='success') as success,
 max(r.total_feed_jobs) as baseline,
 count(*) filter(where r.seq<=3 and r.status='success' and r.finished_at is not null
 and r.total_feed_jobs between 1 and s.max_jobs-1 and r.local_jobs between 1 and r.total_feed_jobs
 and r.records_written=r.local_jobs and k.n=r.local_jobs) as good,
 min(r.started_at) filter(where r.seq<=3) as oldest,
 max(r.started_at) as newest,min(r.total_feed_jobs) filter(where r.seq<=3) as smallest
 from public.collector_sources s left join public.companies c on lower(c.name)=lower(s.employer_name)
 left join recent r on r.company_id=c.id and r.source_type=s.provider
 left join counts k on k.run_id=r.id
 where s.enabled and s.validation_status='verified' and s.provider in ('greenhouse','lever','ashby','smartrecruiters')
 group by s.id,c.id
)
select *,coalesce(good=3 and smallest*2>=baseline and newest-oldest>=interval '6 hours'
 and newest>now()-interval '9 hours',false) as reliable from verified;

create function hs_guard.classify(reliable boolean, misses int, positives boolean, negatives int)
returns text immutable language sql set search_path=pg_catalog as $$
 select case when positives then 'still_listed' when not reliable or misses<3 then 'monitor'
 when negatives>=2 then 'likely_closed' else 'recheck' end
$$;

create view hs_guard.watch with (security_invoker=true) as
select j.id job_id,j.source_job_id,j.last_seen_at,b.source_id,
 case when b.reliable and j.last_seen_at<b.oldest then 3 else 0 end misses,
 hs_guard.classify(b.reliable is true,case when j.last_seen_at<b.oldest then 3 else 0 end,
 e.latest_present,case when e.span>=interval '4 hours' then 2 else 0 end) phase
from public.jobs j left join public.job_source_records sr on sr.job_id=j.id and sr.source_url=j.source_url
left join hs_guard.boards b on b.company_id=j.company_id and b.provider=sr.provider
left join lateral (
 select (array_agg(present order by checked desc))[1] latest_present,
 max(checked) filter(where not present)-min(checked) filter(where not present) span
 from (select present,checked from hs_guard.evidence where job_id=j.id and last_seen=j.last_seen_at
 and checked>now()-interval '48 hours' order by checked desc limit 2) x
) e on true
where j.is_active and j.last_seen_at<now()-interval '9 hours';

create function hs_guard.sweep() returns jsonb language plpgsql set search_path=pg_catalog as $$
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
 'coverage_gaps',(select count(*) from hs_guard.boards where success is null or success<now()-interval '9 hours'),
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
end $$;
-- Service-only interface for a separate, bounded public board verifier.
-- No URLs, user data, credentials or descriptions accepted or returned.
create function public.hs_guard_check(p_result jsonb default null) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare b record; prior record; outcome text; size int; delay_seconds integer;
begin
 if p_result is null then
  return jsonb_build_object('growth_24h',pg_database_size(current_database())-(select (summary->>'db_bytes')::bigint from hs_guard.health where checked<=now()-interval '24 hours' order by checked desc limit 1),'health',(select summary||jsonb_build_object('checked',checked)
    from hs_guard.health order by checked desc limit 1),
   'boards',coalesce((with candidates as materialized (
    select b0.*,last_probe.checked
    from hs_guard.boards b0
    left join lateral (select * from hs_guard.probes p where p.source_id=b0.source_id order by checked desc limit 1) last_probe on true
    where (last_probe.retry_at is null or last_probe.retry_at<=now())
    and (b0.success is null or b0.success<now()-interval '9 hours' or
     exists(select from hs_guard.watch w where w.source_id=b0.source_id and w.phase='recheck'))
    order by last_probe.checked nulls first,b0.source_id limit 16)
    select jsonb_agg(jsonb_build_object('id',a.source_id,'provider',a.provider,'token',a.board_token,
     'targets',coalesce((select jsonb_object_agg(w.job_id,w.source_job_id) from hs_guard.watch w
        where w.source_id=a.source_id and w.phase='recheck' and w.source_job_id is not null),'{}'::jsonb)))
    from candidates a),'[]'::jsonb));
 end if;
 select * into strict b from hs_guard.boards x where x.source_id=(p_result->>'id')::uuid;
 if not pg_try_advisory_xact_lock(hashtextextended(b.source_id::text,184)) then return '"busy"'; end if;
 select * into prior from hs_guard.probes where source_id=b.source_id order by checked desc limit 1;
 if prior.retry_at>now() then return '"cooldown"'; end if;
 outcome:=coalesce(p_result->>'outcome','failed');
 size:=coalesce((p_result->>'size')::integer,0);
 if outcome not in ('complete','limited','failed','incomplete') or size not between 0 and 5000
 then raise exception 'Invalid probe'; end if;
 if outcome='complete' and (size=0 or size*2<b.baseline or jsonb_typeof(p_result->'checks') is distinct from 'object')
 then outcome:='incomplete'; end if;
 delay_seconds:=greatest(case when outcome='limited' then 86400 when outcome<>'complete' then 28800
   when b.success is null or b.success<now()-interval '9 hours' then 86400 else 14400 end,
   least(31536000,coalesce((p_result->>'retry')::int,0)));
 insert into hs_guard.probes(source_id,outcome,size,retry_at)
 values (b.source_id,outcome,size,now()+make_interval(secs=>delay_seconds));
 if outcome='complete' then
  insert into hs_guard.evidence(job_id,last_seen,present)
  select w.job_id,w.last_seen_at,(r.value->>'present')::boolean
  from hs_guard.watch w join jsonb_each(p_result->'checks') r on r.key=w.job_id::text
  where w.source_id=b.source_id and w.phase='recheck' and w.source_job_id=r.value->>'external'
    and jsonb_typeof(r.value->'present')='boolean' on conflict do nothing;
 end if;
 return to_jsonb(outcome);
end $$;
revoke all on function public.hs_guard_check(jsonb) from public,anon,authenticated;
grant execute on function public.hs_guard_check(jsonb) to service_role;
revoke all on all functions in schema hs_guard from public,anon,authenticated,service_role;
revoke all on all tables in schema hs_guard from public,anon,authenticated,service_role;
select cron.schedule('hs-collector-guard-v1','53 * * * *',
 $cron$set lock_timeout='1s'; set statement_timeout='15s'; select hs_guard.sweep();$cron$);
