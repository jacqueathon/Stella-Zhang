set local lock_timeout='2s';
create schema atlas_intel;
revoke all on schema atlas_intel from public,anon,authenticated,service_role;
alter default privileges in schema atlas_intel revoke all on tables from public,anon,authenticated,service_role;
create table atlas_intel.sources(
 id uuid primary key default gen_random_uuid(),
 name text not null check(btrim(name)<>''),
 kind text not null check(kind in ('press_release','news','company_blog','social_post','forum','employee_review','filing','funding','layoff_notice','university','event','government','other')),
 feed_url text not null unique check(octet_length(feed_url)<=2000) check(feed_url ~ '^https?://[^[:space:]]+$'),
 storage_policy text not null default 'metadata' check(storage_policy in ('metadata','excerpt','full')),
 enabled boolean not null default false, permission_note text,
 created_at timestamptz not null default now(),
 check(not enabled or coalesce(btrim(permission_note),'')<>'')
);
create table atlas_intel.documents(
 id uuid primary key default gen_random_uuid(),
 source_id uuid not null references atlas_intel.sources,
 canonical_url text not null check(octet_length(canonical_url)<=2000) check(canonical_url ~ '^https?://[^[:space:]]+$'),
 external_id text, created_at timestamptz not null default now(),
 unique(source_id,external_id)
);
create unique index documents_url on atlas_intel.documents(canonical_url);
create table atlas_intel.document_versions(
 id uuid primary key default gen_random_uuid(),
 document_id uuid not null references atlas_intel.documents,
 title text not null check(btrim(title)<>''),
 published_at timestamptz, observed_at timestamptz not null default now(),
 content text, content_sha256 text not null check(content_sha256 ~ '^[0-9a-f]{64}$'),
 collector_version text not null check(btrim(collector_version)<>''),
 unique(document_id,content_sha256),
 check(observed_at<=clock_timestamp())
);
create index versions_time on atlas_intel.document_versions(observed_at);
create table atlas_intel.signals(
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null references public.companies(id),
 event_key text not null check(btrim(event_key)<>'' and length(event_key)<=300),
 kind text not null check(kind in ('expansion','funding','contract','product_launch','financial_results','layoffs','hiring_freeze','hiring_plan','sentiment','campus_recruitment','partnership','office_opening','restructuring','other')),
 event_date date, region text, department text, summary text not null check(btrim(summary)<>''),
 sentiment numeric check(sentiment between -1 and 1),
 confidence numeric check(confidence between 0 and 1),
 extractor_version text not null check(btrim(extractor_version)<>''),
 created_at timestamptz not null default now(),
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 reviewed_at timestamptz,
 check((status='pending')=(reviewed_at is null)),
 check(reviewed_at>=created_at),
 unique(company_id,event_key,extractor_version)
);
create index signals_timeline on atlas_intel.signals(company_id,event_date desc);
create table atlas_intel.evidence(
 signal_id uuid not null references atlas_intel.signals,
 version_id uuid not null references atlas_intel.document_versions,
 excerpt text check(length(excerpt) between 1 and 1200), locator text,
 linked_at timestamptz not null default now(),
 primary key(signal_id,version_id)
);
create index evidence_version on atlas_intel.evidence(version_id);
create view atlas_intel.timeline with(security_invoker=true) as
select distinct on (s.company_id,s.event_key) s.*,proof.known_at,proof.sources from atlas_intel.signals s
join lateral (
 select greatest(s.reviewed_at,min(greatest(v.observed_at,v.published_at,e.linked_at))) known_at,
 count(distinct d.source_id) sources
 from atlas_intel.evidence e join atlas_intel.document_versions v on e.version_id=v.id
 join atlas_intel.documents d on v.document_id=d.id
 where e.signal_id=s.id and greatest(v.observed_at,v.published_at,e.linked_at)<=now()
 having count(*)>0
) proof on true where s.status='approved' and s.reviewed_at<=now() order by s.company_id,s.event_key,s.reviewed_at desc,s.created_at desc,s.id;
create view atlas_intel.weekly_job_observations with(security_invoker=true) as
select company_id,date_trunc('week',first_seen_at at time zone 'America/Los_Angeles')::date week_start,
 count(*) first_seen_jobs,min(first_seen_at) first_observation,max(first_seen_at) last_observation
 from public.jobs where first_seen_at is not null group by 1,2;
comment on view atlas_intel.weekly_job_observations is 'First discovery by HydraStack, including initial imports. Not employer posting dates or confirmed hires. Missing weeks do not imply zero.';
create view atlas_intel.legacy_signals with(security_invoker=true) as
select s.*,c.id candidate_company_id from public.employer_signals s left join public.companies c on lower(btrim(s.employer_name))=lower(btrim(c.name));
comment on view atlas_intel.legacy_signals is 'Name matches are candidates only. Directory entries and LCA records do not establish job openings or sponsorship.';
alter table atlas_intel.sources enable row level security;
alter table atlas_intel.documents enable row level security;
alter table atlas_intel.document_versions enable row level security;
alter table atlas_intel.signals enable row level security;
alter table atlas_intel.evidence enable row level security;
revoke all on all tables in schema atlas_intel from public,anon,authenticated,service_role;
