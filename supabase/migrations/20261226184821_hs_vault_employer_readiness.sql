-- Private roster for licensed counts. Retain keys even if collection later stops.
set local lock_timeout='1s';
create view hs_vault.current_employers as
 select employer_name as employer from public.collector_sources
 where enabled and nullif(trim(employer_name),'') is not null
 union select name from atlas_top.targets;
create table hs_vault.licensed_employers(employer text primary key);
alter table hs_vault.licensed_employers enable row level security;
revoke all on hs_vault.current_employers, hs_vault.licensed_employers from public,anon,authenticated,service_role;
insert into hs_vault.licensed_employers select employer from hs_vault.current_employers;
alter table hs_vault.licensed_counts
 drop constraint licensed_counts_employer_fkey,
 add constraint licensed_counts_employer_fkey foreign key(employer)
 references hs_vault.licensed_employers(employer);

-- Compare quarter presence only. No licensed volumes or individual export IDs in the UI.
create function hs_vault.coverage_v1() returns jsonb language sql stable
set search_path=pg_catalog set jit=off as $$
 with bounds as (
   select date_trunc('quarter',now() at time zone 'America/Los_Angeles')::date stop
 ), periods as (
   select q::date q from bounds, generate_series(
    greatest(timestamp '2022-01-01',stop-interval '5 years'),
    stop-interval '3 months',interval '3 months') q
 ), dated as (
   select distinct employer,date_trunc('quarter',reported::timestamp)::date q from hs_vault.history
   where reported is not null
 ), licensed as (
   select distinct employer,quarter_start q,scope from hs_vault.licensed_counts
 ), detail as (
   select e.employer, array_agg(to_char(p.q,'YYYY "Q"Q') order by p.q)
      filter(where d.q is null) gaps,
      (select jsonb_object_agg(scope,n) from
        (select scope,count(*) n from licensed l join periods using(q)
          where l.employer=e.employer group by scope) s) scopes
   from hs_vault.current_employers e cross join periods p
   left join dated d on d.employer=e.employer and d.q=p.q group by e.employer
 )
 select jsonb_build_object('quarters',(select count(*) from periods),
   'first',(select min(q) from periods),'last',(select max(q) from periods),
   'firms',(select jsonb_agg(detail order by employer) from detail))
$$;
revoke all on function hs_vault.coverage_v1() from public,anon,authenticated,service_role;

-- Keep the existing restricted reader and all other fields intact.
create or replace function hs_vault.totals() returns jsonb language sql stable set search_path=pg_catalog set jit=off as $$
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
 'coverage',hs_vault.coverage_v1(),
 'space',pg_database_size(current_database()),
 'recent_failures',(select count(*) from cron.job_run_details r join cron.job j using(jobid)
 where j.jobname like 'vault-%' and r.start_time>now()-interval '24 hours' and r.status='failed')
 )
$$;
