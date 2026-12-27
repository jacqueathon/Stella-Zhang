-- Private research annotations. No connection to scores, model inputs or publication.
set local lock_timeout='1s';
create table z2_workforce.research_notes(
 employer text not null references z2_workforce.panel(employer),
 url text primary key check(url ~ '^https://[^/]+/' and length(url)<1000),
 observed date not null,
 published date check(published<=observed),
 site text not null check(length(site) between 1 and 80),
 access text not null check(length(access) between 1 and 50),
 batch text not null,
 topic text not null,
 summary text not null check(length(summary) between 12 and 600),
 question text check(length(question) between 10 and 280),
 constraint evidence_only check (question is null or topic in
 ('management','culture','tools','workload','schedule','pay','progression','stability','change'))
);
alter table z2_workforce.research_notes enable row level security;
revoke all on z2_workforce.research_notes from public,anon,authenticated,service_role;
