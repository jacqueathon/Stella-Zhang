"""Print a rollback-only integration test for the SQL editor. No credentials required."""
from pathlib import Path

sql = Path(__file__).with_name('publication.sql').read_text()
for source in ('public.customer_workspaces', 'public.customer_resume_vault', 'public.jobs',
               'career_feed.listings', 'career_feed.job_versions', 'z2_evidence.packs'):
    sql = sql.replace(source, 'z11_fixture.' + source.split('.')[1])
sql = sql.replace('z11_private', 'z11_test_private').replace('public.z11_', 'public.z11_test_')
print("""begin;
set local statement_timeout='12s';
create schema z11_fixture;
create table z11_fixture.customer_workspaces(owner_id uuid primary key,revision uuid);
create table z11_fixture.customer_resume_vault(owner_id uuid primary key,revision bigint);
create table z11_fixture.jobs(id uuid,company_id uuid,is_active boolean,description text);
create table z11_fixture.listings(id uuid,employer text,title text,location text);
create table z11_fixture.job_versions(job_id uuid,revision bigint,description text,raw_description text);
create table z11_fixture.packs(company_id uuid,employer text,captured timestamptz,inputs jsonb);
insert into z11_fixture.customer_workspaces values
 ('11111111-1111-4111-8111-111111111111',gen_random_uuid()),
 ('22222222-2222-4222-8222-222222222222',gen_random_uuid());
insert into z11_fixture.jobs values ('33333333-3333-4333-8333-333333333333',gen_random_uuid(),true,'Raw');
insert into z11_fixture.listings select id,'Example','Analyst','Irvine' from z11_fixture.jobs;
insert into z11_fixture.job_versions select id,1,'Example posting',description from z11_fixture.jobs;
insert into z11_fixture.packs select company_id,'Example',now()-interval '1 day','{"news":"Example"}' from z11_fixture.jobs;
""")
print(sql)
print("""
do $test$
declare
  u uuid:='11111111-1111-4111-8111-111111111111';
  b uuid:='22222222-2222-4222-8222-222222222222';
  j text:='33333333-3333-4333-8333-333333333333';
  h text:=encode(sha256(convert_to('Example posting','UTF8')),'hex');
  candidate uuid;
  result jsonb;
begin
  if has_function_privilege('anon','public.z11_test_reviewed_reading(text,text)','EXECUTE')
    or has_function_privilege('authenticated','z11_test_private.approve(uuid,text)','EXECUTE')
    or has_table_privilege('authenticated','z11_test_private.readings','SELECT')
    then raise exception 'invalid privileges'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'is_anonymous',false)::text,true);
  set local role authenticated;
  if public.z11_test_reading_consent(true) then raise exception 'enrolment on'; end if;
  reset role;
  update z11_test_private.settings set accepting=true;
  set local role authenticated;
  if not public.z11_test_reading_consent(true) then raise exception 'opt in'; end if;
  reset role;
  insert into z11_test_private.readings(consent_id,listing_id,source_token,context,question,expires_at)
    select consent_id,j::uuid,source_token,'Example context','What would success look like?',now()+interval '7 days'
    from z11_test_private.inputs(u,j::uuid) returning id into strict candidate;
  update z11_test_private.settings set serving=true;
  if public.z11_test_reviewed_reading(j,h) is not null then raise exception 'draft visible'; end if;
  update z11_test_private.settings set serving=false;
  if not z11_test_private.approve(candidate,'test') then raise exception 'review failed'; end if;
  if public.z11_test_reviewed_reading(j,h) is not null then raise exception 'switch bypass'; end if;
  update z11_test_private.settings set serving=true;
  set local role authenticated;
  result:=public.z11_test_reviewed_reading(j,h);
  if result->>'context' is distinct from 'Example context' or result->>'owner_id' is distinct from u::text
     or result->>'description_sha256' is distinct from h or result->>'status' is distinct from 'approved'
     or (result->>'expires_at')::timestamptz is distinct from now()+interval '6 days'
     or current_setting('response.headers') not like '%no-store%' then raise exception 'bad contract'; end if;
  if public.z11_test_reviewed_reading(j,repeat('0',64)) is not null
     or public.z11_test_reviewed_reading('invalid',h) is not null then raise exception 'bad ID or digest'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',b,'is_anonymous',false)::text,true);
  perform public.z11_test_reading_consent(true);
  if public.z11_test_reviewed_reading(j,h) is not null then raise exception 'other account'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'is_anonymous',true)::text,true);
  if public.z11_test_reviewed_reading(j,h) is not null then raise exception 'anonymous'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'is_anonymous',false)::text,true);
  reset role;
  insert into z11_fixture.customer_resume_vault values(u,1);
  if public.z11_test_reviewed_reading(j,h) is not null then raise exception 'resume stale'; end if;
  delete from z11_fixture.customer_resume_vault;
  update z11_fixture.job_versions set revision=2;
  if public.z11_test_reviewed_reading(j,h) is not null then raise exception 'job stale'; end if;
  update z11_fixture.job_versions set revision=1;
  update z11_fixture.jobs set is_active=false;
  if public.z11_test_reviewed_reading(j,h) is not null then raise exception 'closed listing'; end if;
  update z11_fixture.jobs set is_active=true;
  update z11_fixture.packs set captured=now()-interval '9 days';
  if public.z11_test_reviewed_reading(j,h) is not null then raise exception 'evidence stale'; end if;
  update z11_fixture.packs set captured=now()-interval '1 day';
  if public.z11_test_reviewed_reading(j,h) is null then raise exception 'fixture reset'; end if;
  update z11_test_private.approvals set revoked_at=now();
  if public.z11_test_reviewed_reading(j,h) is not null then raise exception 'revoked'; end if;
  update z11_test_private.approvals set revoked_at=null;
  update z11_fixture.customer_workspaces set revision=gen_random_uuid();
  if public.z11_test_reviewed_reading(j,h) is not null then raise exception 'profile stale'; end if;
  set local role authenticated;
  perform public.z11_test_reading_consent(false);
  reset role;
  if exists(select from z11_test_private.readings) or exists(select from z11_test_private.approvals)
    then raise exception 'withdrawal'; end if;
end $test$;
select 'pass' as integration;
rollback;
""")
