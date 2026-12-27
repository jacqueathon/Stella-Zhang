set local lock_timeout='1s';
create schema z2_evidence;
revoke all on schema z2_evidence from public,anon,authenticated,service_role;
create table z2_evidence.packs (
  captured timestamptz not null default transaction_timestamp(),
  roster_date date not null,
  company_id uuid not null,
  employer text not null,
  review_links_only jsonb not null,
  inputs jsonb not null check(jsonb_typeof(inputs)='object' and inputs ?&
   array['roles','functions','results','history','organisation','products','peers','workforce','sentiment']),
  primary key(captured,company_id),
  unique(captured,employer)
);
alter table z2_evidence.packs enable row level security;
revoke all on z2_evidence.packs from public,anon,authenticated,service_role;
