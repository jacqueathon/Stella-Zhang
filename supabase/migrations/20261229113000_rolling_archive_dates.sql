-- Existing security-definer writers also reject future observations.
set local lock_timeout='1s';
alter table atlas_metrics.history_snapshots
 drop constraint history_snapshots_cutoff_check,
 add constraint history_snapshots_cutoff_check check (cutoff between date '2024-01-01' and current_date);
alter table atlas_metrics.pro_runs
 drop constraint pro_runs_observed_check,
 add constraint pro_runs_observed_check check (observed between date '2024-01-01' and current_date);

create or replace view atlas_metrics.discovery_coverage with (security_invoker=true) as
with cohort as (
 select distinct company_id,employer from atlas_metrics.history_baseline
), periods as (
 select d::date as q from generate_series(timestamp '2024-01-01',date_trunc('quarter',current_date::timestamp),interval '3 months') d
), ads as (
 select company_id,date_trunc('quarter',reported_date::timestamp)::date q,count(*) as reports
 from atlas_metrics.archive_ads group by 1,2
), published as (
 select company_id,date_trunc('quarter',event_at at time zone 'America/Los_Angeles')::date q,count(*) as surviving
 from atlas_metrics.board_evidence where applied group by 1,2
)
select c.company_id,c.employer,p.q,a.reports,b.surviving
from cohort c cross join periods p
left join ads a on a.company_id=c.company_id and a.q=p.q
left join published b on b.company_id=c.company_id and b.q=p.q;
