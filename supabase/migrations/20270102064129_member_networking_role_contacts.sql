-- Independent read model for the signed-in directory. No grants on private
-- review tables, triggers, background work or client writes. Empty on install.
set local lock_timeout = '1s';
set local statement_timeout = '8s';
create table public.networking_role_contacts (
  id text primary key check ((id collate "C") ~ '^net-[a-f0-9]{24}$'),
  name text not null check (length(btrim(name)) between 1 and 180),
  title text not null check (length(btrim(title)) between 1 and 180),
  company text not null check (length(btrim(company)) between 1 and 160),
  city text not null check (length(city)<=100),
  executive boolean not null,
  uci_graduate boolean not null,
  source_url text not null check (length(source_url)<=512 and
    (source_url collate "C") ~ '^https://([a-z0-9-]+[.])+[a-z]{2,24}/[^[:space:]]*$'),
  linkedin_url text not null check ((linkedin_url collate "C") ~ '^https://www[.]linkedin[.]com/in/[A-Za-z0-9_-]{1,100}$'),
  checked_on date,
  expires_at timestamptz not null check (isfinite(expires_at)),
  scope_urls text[] not null check (cardinality(scope_urls) <= 120 and array_position(scope_urls,null) is null),
  enabled boolean not null default false,
  check (checked_on is not null or cardinality(scope_urls)>0),
  check (checked_on is null or checked_on <= (expires_at at time zone 'UTC')::date)
);
create unique index networking_role_contacts_link on public.networking_role_contacts (lower(linkedin_url));
alter table public.networking_role_contacts enable row level security;
alter table public.networking_role_contacts force row level security;
revoke all on table public.networking_role_contacts from public,anon,authenticated,service_role,authenticator;
grant select on public.networking_role_contacts to authenticated;
create policy member_role_directory on public.networking_role_contacts
  for select to authenticated using (
    enabled and expires_at > now() and (checked_on is null or checked_on <= current_date)
    and (select auth.jwt()->>'is_anonymous') = 'false'
    and (select exists (select 1 from public.customer_workspaces w where w.owner_id=(select auth.uid())))
  );
comment on table public.networking_role_contacts is
  'Member-only professional directory. Enable only manually released projections. Disable a row to withdraw it. No verified hiring assignments.';
comment on column public.networking_role_contacts.scope_urls is
  'Exact posting URLs for role recommendations. An empty list is valid only with a dated review.';
comment on column public.networking_role_contacts.expires_at is
  'Membership access cutoff, distinct from the review date. Undated scoped profiles have a maximum 30-day release from the export.';
