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
    '{"accepted_terms":true,"marketing_opt_in":false,"matching_notice_version":"2027-01-01.2","owner_id":"ignored"}'),
  ('00000000-0000-4000-8000-000000000003',
    '{"accepted_terms":true,"marketing_opt_in":true,"matching_notice_version":"2027-01-01.2"}');
insert into auth.users (id) values
  ('00000000-0000-4000-8000-000000000004'),
  ('00000000-0000-4000-8000-000000000005');
-- An auto-confirmed sign-up, an admin account and an invite.
update auth.users set email_confirmed_at = now() where id in
  ('00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000004');
update auth.users set invited_at = now() where id = '00000000-0000-4000-8000-000000000005';
insert into auth.users (id, raw_app_meta_data) values (gen_random_uuid(), '{"provider":"linkedin_oidc"}');
insert into auth.users (id, encrypted_password) values (gen_random_uuid(), '');
set constraints all immediate;

-- Registration needs only the current terms. Absent, null, string, numeric
-- and structured marketing values must never be interpreted as a yes.
savepoint optional_marketing;
insert into auth.users (id, raw_user_meta_data)
select gen_random_uuid(), '{"matching_notice_version":"2027-01-01.2","accepted_terms":true}'::jsonb || extra
  from (values ('{}'::jsonb), ('{"marketing_opt_in":null}'), ('{"marketing_opt_in":"true"}'),
               ('{"marketing_opt_in":1}'), ('{"marketing_opt_in":[true]}'), ('{"marketing_opt_in":{"yes":true}}')) v(extra);
reset role;
do $$
begin
  if (select count(*) from public.customer_matching_consents) <> 8
    or (select count(*) from public.customer_matching_consents
        where surface = 'registration' and accepted_terms is true and accepted_resume_matching is null
          and marketing_opt_in is false and owner_id not in
          ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003')) <> 6
  then raise exception 'Missing or invalid marketing choice caused an incorrect registration receipt'; end if;
end;
$$;
rollback to optional_marketing;
release savepoint optional_marketing;

-- These operations never create further receipts or change an existing one.
update auth.users set raw_user_meta_data = '{"accepted_terms":false,"marketing_opt_in":true}',
  last_sign_in_at = now(), encrypted_password = 'synthetic-reset';
do $$
declare
  bad jsonb;
  valid jsonb := '{"matching_notice_version":"2027-01-01.2","accepted_terms":true,"marketing_opt_in":true}';
begin
  foreach bad in array array[
    null::jsonb, '{}'::jsonb, valid - 'accepted_terms', valid - 'matching_notice_version',
    valid || '{"matching_notice_version":"2027-01-01.1"}', valid || '{"matching_notice_version":null}',
    valid || '{"accepted_terms":false}', valid || '{"accepted_terms":null}',
    valid || '{"accepted_terms":1}', valid || '{"accepted_terms":"true"}'
  ] loop
    begin
      insert into auth.users (id, raw_user_meta_data) values (gen_random_uuid(), bad);
      raise exception 'Invalid registration passed with %', bad;
    exception when check_violation then
      if sqlerrm <> 'Accept the current terms to register.' then raise; end if;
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
         where surface = 'registration' and accepted_terms is true and accepted_resume_matching is null
           and notice_version = '2027-01-01.2' and accepted_at >= transaction_timestamp()
           and ((owner_id = '00000000-0000-4000-8000-000000000001' and marketing_opt_in is false)
             or (owner_id = '00000000-0000-4000-8000-000000000003' and marketing_opt_in is true))) <> 2
  then raise exception 'Registration receipts or rollback incorrect'; end if;
  if has_column_privilege('authenticated','public.customer_matching_consents','accepted_resume_matching','insert')
     or has_column_privilege('authenticated','public.customer_matching_consents','accepted_terms','insert')
     or has_column_privilege('authenticated','public.customer_matching_consents','marketing_opt_in','insert')
  then raise exception 'Unexpected direct write access to consent flags'; end if;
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
    values (auth.uid(), 'profile', '2027-01-01.2'), (auth.uid(), 'profile', '2027-01-01.2'),
           (auth.uid(), 'company', '2027-01-01.2')
    returning 1
) select count(*) from receipts;
select pg_temp.must_deny($q$insert into public.customer_matching_consents(owner_id,surface,notice_version)
  values ('00000000-0000-4000-8000-000000000002','profile','2027-01-01.2')$q$);
select pg_temp.must_deny($q$insert into public.customer_matching_consents(owner_id,surface,notice_version)
  values (auth.uid(),'registration','2027-01-01.2')$q$);
select pg_temp.must_deny($q$insert into public.customer_matching_consents(owner_id,surface,notice_version)
  values (auth.uid(),'company','2027-01-01.1')$q$);
select pg_temp.must_deny($q$insert into public.customer_matching_consents(owner_id,surface,notice_version,marketing_opt_in)
  values (auth.uid(),'profile','2027-01-01.2',true)$q$);
select pg_temp.must_deny($q$insert into public.customer_matching_consents(owner_id,surface,notice_version,accepted_terms)
  values (auth.uid(),'company','2027-01-01.2',true)$q$);
select pg_temp.must_deny($q$insert into public.customer_matching_consents(owner_id,surface,notice_version,accepted_at)
  values (auth.uid(),'company','2027-01-01.2',now())$q$);
select pg_temp.must_deny($q$insert into public.customer_matching_consents(owner_id,surface,notice_version,id)
  values (auth.uid(),'profile','2027-01-01.2',gen_random_uuid())$q$);
select pg_temp.must_deny('select * from public.customer_matching_consents');
select pg_temp.must_deny($q$update public.customer_matching_consents set surface='company'$q$);
select pg_temp.must_deny('update public.customer_matching_consents set marketing_opt_in=true');
select pg_temp.must_deny('delete from public.customer_matching_consents');
select set_config('request.jwt.claims', '{"is_anonymous":true}', true);
select pg_temp.must_deny($q$insert into public.customer_matching_consents(owner_id,surface,notice_version)
  values (auth.uid(),'profile','2027-01-01.2')$q$);
set local role anon;
select pg_temp.must_deny($q$insert into public.customer_matching_consents(owner_id,surface,notice_version)
  values (auth.uid(),'company','2027-01-01.2')$q$);
select pg_temp.must_deny('select * from public.customer_matching_consents');
reset role;

do $$
begin
  if (select count(*) from public.customer_matching_consents) <> 5
     or (select count(*) from public.customer_matching_consents where accepted_terms is null and marketing_opt_in is null
         and accepted_resume_matching is true and surface in ('profile','company') and accepted_at >= transaction_timestamp()
         and owner_id = '00000000-0000-4000-8000-000000000001') <> 3
     or not exists (select from public.customer_matching_consents where surface = 'registration'
         and owner_id = '00000000-0000-4000-8000-000000000001' and marketing_opt_in is false)
  then raise exception 'Incorrect résumé receipts'; end if;
  delete from auth.users where id = '00000000-0000-4000-8000-000000000001';
  if (select count(*) from public.customer_matching_consents) <> 1
     or exists (select from public.customer_matching_consents where owner_id <> '00000000-0000-4000-8000-000000000003')
  then raise exception 'Deletion did not isolate owners'; end if;
end;
$$;
rollback;
