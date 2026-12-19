create table public.employer_signals (
  employer_key text not null, employer_name text not null,
  source text not null check (source in ('uci_fair','dol_lca','la_city','hb_city')),
  region text not null, period text not null, source_url text not null,
  certified_lcas integer, first_seen date not null default current_date, last_seen date not null,
  primary key (employer_key,source,region,period),
  check ((source='dol_lca') = (certified_lcas is not null) and coalesce(certified_lcas,1)>0)
);
create table public.external_job_leads (
  platform text not null, external_id text not null, title text not null, employer_name text not null,
  employer_key text not null, location text not null, posting_url text not null,
  evidence_type text not null, first_seen date not null default current_date, last_seen date not null,
  primary key (platform,external_id),
  check ((platform='indeed' and evidence_type='search_card' and external_id ~ '^[a-f0-9]{16}$'
    and posting_url='https://www.indeed.com/viewjob?jk='||external_id)
    or (platform='linkedin' and evidence_type='search_index' and external_id ~ '^[0-9]{7,14}$'
    and posting_url='https://www.linkedin.com/jobs/view/'||external_id))
);
alter table public.employer_signals enable row level security;
alter table public.external_job_leads enable row level security;
create index external_leads_key_idx on public.external_job_leads(employer_key,last_seen desc);
create view public.regional_employer_review with (security_invoker=true) as
with signals as (
 select employer_key,min(employer_name) employer_name,
 bool_or(source='uci_fair') fair, bool_or(source='dol_lca') lca,
 bool_or(source in ('la_city','hb_city')) directory,
 max(last_seen) observed from public.employer_signals group by employer_key
)
select s.*, d.prospect_id, d.uci_program, d.board_hint,
 case when fair and (lca or directory or d.employer_key is not null) then 1
      when fair or d.uci_program is not null then 2 when lca then 3 else 4 end as priority
from signals s left join public.employer_discovery_leads d using(employer_key);
revoke all on public.employer_signals,public.external_job_leads,public.regional_employer_review from public,anon,authenticated,service_role;
grant select,insert,update on public.employer_signals,public.external_job_leads to service_role;
grant select on public.regional_employer_review to service_role;
notify pgrst,'reload schema';
