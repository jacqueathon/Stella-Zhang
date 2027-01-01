-- Empty disposable PostgreSQL cluster only. Includes its own fixture and migration.
-- psql -X -v ON_ERROR_STOP=1 -f tests/account/matching-consent.sql
begin;
\ir local-auth-fixture.sql
create function auth.jwt() returns jsonb language sql stable as $$
  select nullif(current_setting('request.jwt.claims', true), '')::jsonb
$$;
alter table auth.users
  add column raw_app_meta_data jsonb default '{"provider":"email"}',
  add column raw_user_meta_data jsonb,
  add column encrypted_password text default 'synthetic',
  add column invited_at timestamptz,
  add column email_confirmed_at timestamptz,
  add column last_sign_in_at timestamptz;
create role fixture_auth_writer nologin;
grant usage on schema auth to fixture_auth_writer;
grant insert, update, select on auth.users to fixture_auth_writer;
-- Existing unconfirmed account, and permissive legacy defaults on new public tables.
insert into auth.users (id) values ('00000000-0000-4000-8000-000000000002');
alter default privileges in schema public grant all on tables to anon, authenticated;
\ir ../../supabase/migrations/20270101075520_customer_matching_consents.sql

-- Auth is a separate database role with no grant on the receipt table.
set local role fixture_auth_writer;
insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-4000-8000-000000000001',
    '{"accepted_terms":true,"accepted_job_matching":true,"matching_notice_version":"2027-01-01.1","owner_id":"ignored"}'),
  ('00000000-0000-4000-8000-000000000003',
    '{"accepted_terms":true,"accepted_job_matching":true,"matching_notice_version":"2027-01-01.1"}');
insert into auth.users (id) values
  ('00000000-0000-4000-8000-000000000004'),
  ('00000000-0000-4000-8000-000000000005');
-- An auto-confirmed sign-up with acknowledgements, an admin account and an invite.
update auth.users set email_confirmed_at = now() where id in
  ('00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000004');
update auth.users set invited_at = now() where id = '00000000-0000-4000-8000-000000000005';
insert into auth.users (id, raw_app_meta_data) values (gen_random_uuid(), '{"provider":"linkedin_oidc"}');
insert into auth.users (id, encrypted_password) values (gen_random_uuid(), '');
set constraints all immediate;

-- These operations never create further receipts or change an existing one.
update auth.users set raw_user_meta_data = '{"accepted_terms":false}',
  last_sign_in_at = now(), encrypted_password = 'synthetic-reset';
do $$
declare
  bad jsonb;
  valid jsonb := '{"matching_notice_version":"2027-01-01.1","accepted_terms":true,"accepted_job_matching":true}';
begin
  foreach bad in array array[
    null::jsonb, '{}'::jsonb, valid - 'accepted_terms', valid - 'accepted_job_matching',
    valid - 'matching_notice_version', valid || '{"matching_notice_version":"old"}',
    valid || '{"accepted_terms":false}', valid || '{"accepted_job_matching":false}',
    valid || '{"accepted_job_matching":"true"}', valid || '{"accepted_terms":"true"}'
  ] loop
    begin
      insert into auth.users (id, raw_user_meta_data) values (gen_random_uuid(), bad);
      raise exception 'Invalid registration passed with %', bad;
    exception when check_violation then
      if sqlerrm <> 'Accept the current terms and job matching notice to register.' then raise; end if;
    end;
  end loop;
end;
$$;
reset role;
do $$
begin
  if (select count(*) from auth.users) <> 7
     or (select count(*) from public.customer_matching_consents) <> 2
     or (select count(distinct owner_id) from public.customer_matching_consents
         where surface = 'registration' and accepted_terms and accepted_job_matching
           and notice_version = '2027-01-01.1' and accepted_at >= transaction_timestamp()
           and owner_id in ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000003')) <> 2
  then raise exception 'Registration receipts or rollback incorrect'; end if;
  if has_schema_privilege('authenticated','matching_consent_private','usage')
     or has_function_privilege('authenticated','matching_consent_private.record_registration()','execute')
     or has_function_privilege('anon','matching_consent_private.record_registration()','execute')
  then raise exception 'Private trigger is accessible'; end if;
end;
$$;

-- Exercise the caller's grants and row policies, including a minimal Data API return.
create function pg_temp.must_deny(statement text) returns void language plpgsql as $$
begin
  execute statement;
  raise exception 'Permission unexpectedly granted for %', statement;
exception when insufficient_privilege then null;
end;
$$;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claims', '{"is_anonymous":false}', true);
with receipts as (
  insert into public.customer_matching_consents (owner_id, surface, notice_version)
    values (auth.uid(), 'profile', '2027-01-01.1'), (auth.uid(), 'profile', '2027-01-01.1'),
           (auth.uid(), 'company', '2027-01-01.1')
    returning 1
) select count(*) from receipts;
select pg_temp.must_deny($q$insert into public.customer_matching_consents(owner_id,surface,notice_version)
  values ('00000000-0000-4000-8000-000000000002','profile','2027-01-01.1')$q$);
select pg_temp.must_deny($q$insert into public.customer_matching_consents(owner_id,surface,notice_version)
  values (auth.uid(),'registration','2027-01-01.1')$q$);
select pg_temp.must_deny($q$insert into public.customer_matching_consents(owner_id,surface,notice_version)
  values (auth.uid(),'company','obsolete')$q$);
select pg_temp.must_deny($q$insert into public.customer_matching_consents(owner_id,surface,notice_version,accepted_at)
  values (auth.uid(),'company','2027-01-01.1',now())$q$);
select pg_temp.must_deny($q$insert into public.customer_matching_consents(owner_id,surface,notice_version,id)
  values (auth.uid(),'profile','2027-01-01.1',gen_random_uuid())$q$);
select pg_temp.must_deny('select * from public.customer_matching_consents');
select pg_temp.must_deny($q$update public.customer_matching_consents set surface='company'$q$);
select pg_temp.must_deny('delete from public.customer_matching_consents');
select set_config('request.jwt.claims', '{"is_anonymous":true}', true);
select pg_temp.must_deny($q$insert into public.customer_matching_consents(owner_id,surface,notice_version)
  values (auth.uid(),'profile','2027-01-01.1')$q$);
set local role anon;
select pg_temp.must_deny($q$insert into public.customer_matching_consents(owner_id,surface,notice_version)
  values (auth.uid(),'company','2027-01-01.1')$q$);
select pg_temp.must_deny('select * from public.customer_matching_consents');
reset role;

do $$
begin
  if (select count(*) from public.customer_matching_consents) <> 5
     or (select count(*) from public.customer_matching_consents where accepted_terms is null
         and accepted_job_matching and surface in ('profile','company') and accepted_at >= transaction_timestamp()
         and owner_id = '00000000-0000-4000-8000-000000000001') <> 3
  then raise exception 'Incorrect résumé receipts'; end if;
  delete from auth.users where id = '00000000-0000-4000-8000-000000000001';
  if (select count(*) from public.customer_matching_consents) <> 1
     or exists (select from public.customer_matching_consents where owner_id <> '00000000-0000-4000-8000-000000000003')
  then raise exception 'Deletion did not isolate owners'; end if;
end;
$$;
rollback;
