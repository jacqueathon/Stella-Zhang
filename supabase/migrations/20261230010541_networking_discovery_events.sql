-- Historical roles remain outside the current directory and the upcoming-events feed.
-- Only the migration owner can add or withdraw reviewed public attributions.
set local lock_timeout = '5s';
create table public.networking_discovery_events (
  name text not null check (length(name) between 3 and 100),
  company text not null check (length(company) between 2 and 140),
  title text not null check (length(title) between 2 and 150),
  topic text not null check (length(topic) between 2 and 180),
  event_date date not null,
  checked_on date not null check (checked_on >= event_date),
  source_url text not null check (
    length(source_url) <= 512 and source_url collate "C" ~
    '^https://(merage[.]uci[.]edu/events/20[0-9]{2}/(0[1-9]|1[0-2])/[A-Za-z0-9_-]{1,180}[.]html|ics[.]uci[.]edu/event/[A-Za-z0-9_-]{1,180}/)$'
  ),
  linkedin_url text check (linkedin_url is null or
    linkedin_url collate "C" ~ '^https://www[.]linkedin[.]com/in/[A-Za-z0-9_-]{1,100}$'),
  published boolean not null default true,
  primary key (source_url, name, company)
);
alter table public.networking_discovery_events enable row level security;
revoke all on public.networking_discovery_events from public, anon, authenticated, service_role;
grant select on public.networking_discovery_events to authenticated;
create policy read_reviewed_past_speakers on public.networking_discovery_events
  for select to authenticated using (
    published and checked_on <= current_date and event_date < current_date
    and event_date >= (current_date - interval '5 years')::date
  );
