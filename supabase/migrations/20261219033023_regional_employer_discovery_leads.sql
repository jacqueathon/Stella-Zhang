create table public.employer_discovery_leads (
  employer_key text primary key,
  prospect_id uuid not null references public.employer_prospects(id),
  employer_name text not null,
  region text not null check(region in ('Orange County','Los Angeles County')),
  city text not null,
  priority integer not null check(priority between 1 and 3),
  feed text not null,
  posting_url text not null check(posting_url like 'https://%'),
  posted_on date not null,
  board_hint text,
  uci_program text,
  uci_year integer,
  uci_url text,
  first_seen date not null default current_date,
  last_seen date not null,
  check ((priority=3 and uci_url is null) or (priority<3 and uci_url is not null))
);
alter table public.employer_discovery_leads enable row level security;
revoke all on public.employer_discovery_leads from public, anon, authenticated, service_role;
grant select,insert,update on public.employer_discovery_leads to service_role;
create index discovery_priority_idx on public.employer_discovery_leads(priority,last_seen desc);
create index discovery_prospect_idx on public.employer_discovery_leads(prospect_id);
notify pgrst,'reload schema';
