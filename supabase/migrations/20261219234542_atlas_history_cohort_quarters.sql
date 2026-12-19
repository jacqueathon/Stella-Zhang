-- Preserve the cohort even if a company leaves the live feed later.
create table atlas_metrics.history_baseline (
  job_id uuid primary key,company_id uuid not null, employer text not null,
  first_observed timestamptz not null, captured_at timestamptz not null default now()
);
alter table atlas_metrics.history_baseline enable row level security;
revoke all on atlas_metrics.history_baseline from public,anon,authenticated;
insert into atlas_metrics.history_baseline(job_id,company_id,employer,first_observed)
select l.id,j.company_id,l.employer,l.discovered from career_feed.listings l
join public.jobs j on j.id=l.id;

-- A missing observation is unknown. These measures overlap and are never additive.
create view atlas_metrics.history_quarters with (security_invoker=true) as
with cohort as (
 select distinct company_id,employer from atlas_metrics.history_baseline
), periods as (
 select d::date as quarter_start from generate_series(timestamp '2025-01-01',
   timestamp '2026-10-01',interval '3 months') d
), board as (
 select company_id,date_trunc('quarter',event_at at time zone 'America/Los_Angeles')::date as q,
   count(*) filter (where applied) as first_published,
   count(*) filter (where field='createdAt') as created_only,
   count(*) filter (where field='releasedDate') as released_only
 from atlas_metrics.board_evidence group by 1,2
), ads as (
 select company_id,date_trunc('quarter',reported_date::timestamp)::date as q,
   count(*) as archive_reports from atlas_metrics.archive_ads group by 1,2
), seen as (
 select company_id,date_trunc('quarter',first_observed at time zone 'America/Los_Angeles')::date as q,
   count(*) as first_observations from atlas_metrics.history_baseline group by 1,2
)
select c.company_id,c.employer,p.quarter_start,
 nullif(b.first_published,0) first_published,nullif(b.created_only,0) created_only,
 nullif(b.released_only,0) released_only,a.archive_reports,s.first_observations
from cohort c cross join periods p
left join board b on b.company_id=c.company_id and b.q=p.quarter_start
left join ads a on a.company_id=c.company_id and a.q=p.quarter_start
left join seen s on s.company_id=c.company_id and s.q=p.quarter_start;
revoke all on atlas_metrics.history_quarters from public,anon,authenticated;
