-- Separate, manually reviewed public professional references. No user uploads,
-- automated publication, web writes, or changes to the existing collectors.
set local lock_timeout = '5s';
create table public.networking_reviewed_profiles (
  id text primary key check (id collate "C" ~ '^net-[0-9a-f]{24}$'),
  kind text not null check (kind in ('portfolio','speaker')),
  name text not null check (length(btrim(name)) between 3 and 100),
  title text not null check (length(btrim(title)) between 2 and 150),
  company text not null check (length(btrim(company)) between 2 and 140),
  topic text not null check (length(btrim(topic)) between 2 and 180),
  event_date date,
  checked_on date not null,
  source_url text not null check (length(source_url)<=350),
  linkedin_url text not null check (
    linkedin_url collate "C" ~ '^https://www[.]linkedin[.]com/in/[A-Za-z0-9_-]{1,100}$'
  ),
  published boolean not null default false,
  constraint reviewed_source_matches_kind check (
    (kind='portfolio' and event_date is null and source_url collate "C" ~
      '^https://(github[.]com/[A-Za-z0-9-]+(/[A-Za-z0-9-]+)?|([a-z0-9-]+[.])+[a-z]{2,24}/)$')
    or (kind='speaker' and event_date is not null and event_date<=checked_on and source_url collate "C" ~
      '^https://(www[.]lennysnewsletter[.]com/p|www[.]cpgguys[.]com|www[.]buzzsprout[.]com/[0-9]+/episodes|pwlcapital[.]com)/[A-Za-z0-9-]+/?$')
  )
);
create unique index reviewed_linkedin_profile on public.networking_reviewed_profiles(lower(linkedin_url));
alter table public.networking_reviewed_profiles enable row level security;
revoke all on public.networking_reviewed_profiles from public, anon, authenticated, service_role;
grant select on public.networking_reviewed_profiles to authenticated;
create policy read_published_reviewed_profiles on public.networking_reviewed_profiles
  for select to authenticated using (
    published and checked_on between current_date - 180 and current_date
    and (event_date is null or (
      event_date<current_date and event_date>=(current_date - interval '5 years')::date
    ))
  );
