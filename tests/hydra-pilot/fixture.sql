-- Disposable PostgreSQL only. Synthetic inputs to the real V2.4 and V2.5 views.
set local time zone 'UTC';
create role anon;
create role authenticated;
create role service_role;
-- Simulate explicit function grants as well as PostgreSQL's PUBLIC default.
alter default privileges in schema public grant execute on functions to anon,authenticated,service_role;
create schema auth;
grant usage on schema auth to anon, authenticated, service_role;
create function auth.jwt() returns jsonb language sql stable as $$
  select nullif(current_setting('request.jwt.claims', true), '')::jsonb
$$;
create function auth.uid() returns uuid language sql stable as $$
  select (auth.jwt()->>'sub')::uuid
$$;
create schema hydra_intel;
create table public.companies (id uuid primary key, name text, website text);
create table hydra_intel.timelines_v23 (company_id uuid primary key, employer text, built_at timestamptz, draft jsonb);
create table hydra_intel.packets_v21 (company_id uuid primary key, employer text, assembled timestamptz, review_leads jsonb);
create table hydra_intel.financial_v22 (company_id uuid primary key, employer text, snapshot timestamptz, report jsonb, ir_documents jsonb);
create temp table roster as
  select n, md5('demo' || n)::uuid id, 'Test employer ' || n as employer, 'test' || n || '.example' website
  from generate_series(1, 96) n;
insert into public.companies select id, employer, website from roster;
insert into hydra_intel.packets_v21 select id, employer, now(), '[{"headline":"PRIVATE_LEAD"}]' from roster;
insert into hydra_intel.financial_v22 select id, employer, now(), '{}', '[]' from roster;
insert into hydra_intel.timelines_v23
select id, employer, now(), jsonb_build_object(
  'employer', employer, 'state', 'private_draft', 'pilot', n <= 10,
  'as_of', current_date, 'hiring_at', now(), 'assembled', now(), 'financial_at', now(),
  'openings', 12, 'departments', '{"engineering":8,"sales":3,"unknown":1}'::jsonb,
  'timeline', '[{"type":"event","text":"PRIVATE_TIMELINE"}]'::jsonb,
  'financial', '{"notes":["PRIVATE_NOTES"],"comparisons":[]}'::jsonb,
  'hypothesis', case when n <= 5 then 'A new line could affect recruitment.' end,
  'alternative', case when n <= 5 then 'Vacancies could also reflect normal turnover.' end,
  'implication', 'PRIVATE_IMPLICATION', 'review_count', 777, 'operator_extra', 'PRIVATE_EXTRA'
) from roster;
