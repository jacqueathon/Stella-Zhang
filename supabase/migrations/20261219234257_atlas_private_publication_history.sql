-- Private audit trail. No write dependency from either scheduled collector.
create table atlas_metrics.board_evidence (
 job_id uuid primary key, company_id uuid not null, provider text not null,
 board_token text not null, external_id text not null,
 field text not null check (field in ('first_published','createdAt','releasedDate','publishedAt')),
 event_at timestamptz not null, source_url text not null, title text not null,
 saved_at timestamptz not null default now(), applied boolean not null default false,
 check (not applied or (provider='greenhouse' and field='first_published'))
);
create table atlas_metrics.archive_ads (
 repository text not null, archive_id text not null, revision text not null,
 company_id uuid not null, employer text not null, title text not null, locations text not null,
 reported_date date not null, source_url text not null, snapshot_date date not null,
 saved_at timestamptz not null default now(), primary key(repository,archive_id),
 check (reported_date<=snapshot_date and revision ~ '^[0-9a-f]{40}$')
);
alter table atlas_metrics.archive_ads enable row level security;
alter table atlas_metrics.board_evidence enable row level security;
revoke all on atlas_metrics.archive_ads,atlas_metrics.board_evidence from public,anon,authenticated;
create view atlas_metrics.history_coverage with (security_invoker=true) as
with current_jobs as (
 select j.company_id,l.employer,count(*) as listings,count(j.posted_at) as dated,
 count(e.job_id) filter (where e.field <> 'first_published') as other_board_dates,
 min(j.posted_at) as earliest_publication
 from career_feed.listings l join public.jobs j on j.id=l.id
 left join atlas_metrics.board_evidence e on e.job_id=j.id and e.company_id=j.company_id
 group by 1,2
), archived as (
 select company_id,count(*) as archive_ads,min(reported_date) as earliest_archive
 from atlas_metrics.archive_ads group by 1
), observations as (
 select company_id,min(checked) as first_scan,max(checked) as last_scan,count(*) as scans
 from atlas_metrics.scans group by 1
)
select c.*,a.archive_ads,a.earliest_archive,o.first_scan,o.last_scan,o.scans
from current_jobs c left join archived a using(company_id) left join observations o using(company_id);
revoke all on atlas_metrics.history_coverage from public,anon,authenticated;
