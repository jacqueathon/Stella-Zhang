-- Private scan summaries. The collection path does not depend on this reporting job.
create schema atlas_metrics;
revoke all on schema atlas_metrics from public, anon, authenticated;
create table atlas_metrics.scans(
 run_id uuid primary key, company_id uuid not null, source_type text not null,
 checked timestamptz not null, total integer not null, analysts integer not null,
 prior_id uuid, prior_at timestamptz, prior_total integer, appeared integer,
 disappeared integer, first_observed integer, first_analysts integer,
 check(appeared>=0 and disappeared>=0 and first_observed<=appeared)
);
create index atlas_metrics_scan_series on atlas_metrics.scans(company_id,source_type,checked);
revoke all on atlas_metrics.scans from public, anon, authenticated;
create function atlas_metrics.refresh_counts() returns integer language plpgsql set search_path='' as $$
declare written int;
begin
 if not pg_try_advisory_xact_lock(53001953) then return 0; end if;
 with fresh as (
  select r.id,r.company_id,r.source_type,r.finished_at,r.local_jobs,
   count(distinct o.job_id) filter(where s.title ~* '\manalyst\M')::int analysts
  from public.collector_runs r
  left join collector_history.observations o on o.run_id=r.id
  left join collector_history.states s on s.state_id=o.state_id
  where r.status='success' and r.finished_at is not null and r.local_jobs>=0
   and not exists(select 1 from atlas_metrics.scans m where m.run_id=r.id)
  group by r.id
  having count(distinct o.job_id)=r.local_jobs and count(s.state_id)=r.local_jobs
 )
 insert into atlas_metrics.scans(run_id,company_id,source_type,checked,total,analysts)
 select id,company_id,source_type,finished_at,local_jobs,analysts from fresh on conflict do nothing;
 get diagnostics written=row_count;
 if written=0 then return 0; end if;
 with ordered as (
  select s.*,lag(run_id) over w p,lag(checked) over w t,lag(total) over w n
  from atlas_metrics.scans s window w as(partition by company_id,source_type order by checked,run_id)
 ), pending as materialized (
  select * from ordered where p is not null and (prior_id is distinct from p or checked>=
  (select min(checked) from ordered where prior_id is distinct from p))
 ), changes as (
  select g.run_id,g.p,g.t,g.n,count(o.job_id)::int additions,
   count(o.job_id) filter(where seen.id is null)::int firsts,
   count(o.job_id) filter(where seen.id is null and st.title ~* '\manalyst\M')::int first_analysts
  from pending g
  left join collector_history.observations o on o.run_id=g.run_id and not exists(
    select 1 from collector_history.observations b where b.run_id=g.p and b.job_id=o.job_id)
  left join collector_history.states st on o.state_id=st.state_id
  left join lateral (select a.run_id id from collector_history.observations old
    join atlas_metrics.scans a on a.run_id=old.run_id
    where old.job_id=o.job_id and a.company_id=g.company_id and a.source_type=g.source_type
    and (a.checked,a.run_id)<(g.checked,g.run_id) limit 1) seen on true
  group by g.run_id,g.p,g.t,g.n
 )
 update atlas_metrics.scans s set prior_id=c.p,prior_at=c.t,prior_total=c.n,
 appeared=c.additions,disappeared=c.n+c.additions-s.total,first_observed=c.firsts,first_analysts=c.first_analysts
 from changes c where s.run_id=c.run_id;
 return written;
end $$;
revoke all on function atlas_metrics.refresh_counts() from public,anon,authenticated;
select atlas_metrics.refresh_counts();
create view atlas_metrics.windows as
with last_scan as (
 select distinct on(company_id,source_type) company_id,source_type,checked as as_of
 from atlas_metrics.scans order by company_id,source_type,checked desc,run_id desc
)
select l.company_id,l.source_type,l.as_of,w.days,
 min(s.prior_at) as since,count(*)::int as comparisons,
 sum(s.first_observed)::int as new_ids,sum(s.first_analysts)::int as new_analysts,
 sum(s.appeared)::int as appeared,sum(s.disappeared)::int as missing,
 sum(s.total-s.prior_total)::int as net,
 count(*) filter(where s.total=s.prior_total)::int as exact_baseline,
 max(s.checked-s.prior_at) as max_gap,
 coalesce(min(s.prior_at)<=l.as_of-make_interval(days=>w.days)+interval '6 hours'
 and max(s.checked-s.prior_at)<=interval '6 hours' and l.as_of>=now()-interval '6 hours',false) as covered
from last_scan l cross join (values(7),(30)) w(days)
join atlas_metrics.scans s on s.company_id=l.company_id and s.source_type=l.source_type
 and s.prior_at>=l.as_of-make_interval(days=>w.days) and s.checked<=l.as_of
group by 1,2,3,4;
revoke all on atlas_metrics.windows from public,anon,authenticated;
