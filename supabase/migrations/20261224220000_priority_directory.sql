-- Public professional facts only. User interests and rank never enter this table.
create table public.priority_directory (
 id text primary key check (id ~ '^net-[0-9a-f]{24}$'),
 name text not null check (length(name) between 3 and 100),
 title text not null check (length(title) between 2 and 150),
 company text not null check (length(company) between 2 and 140),
 school text not null default '' check (length(school)<=140),
 topic text not null check (length(topic) between 2 and 180),
 kind text not null check (kind in ('speaker','leadership')),
 source_url text not null check (source_url ~ '^https://(www\.edwards\.com|www\.ingrammicro\.com|ics\.uci\.edu|merage\.uci\.edu|sites\.uci\.edu|infosec-conferences\.com|www\.socialmediaexaminer\.com)/[^?#]*$'),
 checked_on date not null,
 published boolean not null default true
);
alter table public.priority_directory enable row level security;
revoke all on public.priority_directory from public,anon,authenticated;
grant select on public.priority_directory to authenticated;
grant select,insert,update on public.priority_directory to service_role;
create policy read_published_professionals on public.priority_directory
for select to authenticated using (published and checked_on <= current_date);
