"""Generate isolated rollback-only SQL with synthetic users and job inputs."""
from pathlib import Path
sql=Path(__file__).with_name('queue.sql').read_text()
for src in ['public.customer_workspaces','career_feed.listings','public.jobs','career_feed.job_versions','z11_private.role_release','z11_private.settings','z11_private.live_cards']:
    sql=sql.replace(src,'qfixture.'+src.split('.')[1])
print("""begin;
set local statement_timeout='8s';
create schema qfixture;
create table qfixture.customer_workspaces(owner_id uuid primary key,revision uuid,skills text,career_goal text,career_focus text);
create table qfixture.jobs(id uuid,is_active boolean,description text);
create table qfixture.listings(id uuid,url text,employer text,title text,location text);
create table qfixture.job_versions(job_id uuid,revision bigint,raw_description text,description text);
create table qfixture.settings(serving boolean);
create table qfixture.role_release(listing_id uuid,card_id uuid,reviewed_at timestamptz);
create table qfixture.live_cards(id uuid,listing_id uuid,context text,question text,staged_at timestamptz);
insert into qfixture.customer_workspaces values
 ('11111111-1111-4111-8111-111111111111',gen_random_uuid(),'SQL','Marketing','Analytics'),
 ('22222222-2222-4222-8222-222222222222',gen_random_uuid(),'R','Finance','Risk');
insert into qfixture.jobs values ('33333333-3333-4333-8333-333333333333',true,'raw');
insert into qfixture.listings select id,'https://example.test/job','Company','Analyst','Irvine' from qfixture.jobs;
insert into qfixture.job_versions select id,1,'raw','Complete posting' from qfixture.jobs;
""")
print(sql.replace('z12_private','qtest').replace('public.z12_job','public.z12_test_job').replace('z12_runner','qtest_runner'))
print("""
do $test$
declare u uuid:='11111111-1111-4111-8111-111111111111';
 b uuid:='22222222-2222-4222-8222-222222222222';
 j uuid:='33333333-3333-4333-8333-333333333333';
 link text:='https://example.test/job'; result jsonb; job uuid; ticket uuid;
 draft jsonb:='{"fit":"SQL","strategy":"Prepare a case","question":"Which metric?"}';
begin
 if has_function_privilege('anon','public.z12_test_job(text,text,uuid)','execute')
 or has_function_privilege('authenticated','qtest.claim()','execute')
 or has_table_privilege('authenticated','qtest.requests','select') then raise exception 'privileges';end if;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'is_anonymous',false)::text,true);
 set local role authenticated;
 if public.z12_test_job(link,'request',j)->>'state' is distinct from 'paused' then raise exception 'off';end if;
 reset role;
 update qtest.control set accepting=true;
 set local role authenticated;
 perform public.z12_test_job(link,'overview',j);
 perform public.z12_test_job(link,'status');
 reset role;
 if exists(select from qtest.requests) then raise exception 'read queued';end if;
 set local role authenticated;
 perform public.z12_test_job(link,'request',j);
 perform public.z12_test_job(link,'request',j);
 reset role;
 if (select count(*) from qtest.requests)<>1 then raise exception 'duplicate';end if;
 result:=qtest.claim();
 if result#>>'{input,skills}' is distinct from 'SQL' or result#>>'{input,description}' is distinct from 'Complete posting'
 or qtest.claim() is not null then raise exception 'claim';end if;
 job:=(result->>'id')::uuid; ticket:=(result->>'lease')::uuid;
 if qtest.submit(job,gen_random_uuid(),draft) or qtest.submit(job,ticket,'{}') then raise exception 'validation';end if;
 if not qtest.submit(job,ticket,draft) then raise exception 'submit';end if;
 if public.z12_test_job(link,'status')->>'report' is not null then raise exception 'private review';end if;
 if not qtest.review(job,true) then raise exception 'review';end if;
 if public.z12_test_job(link,'request',j)->'report' is distinct from draft then raise exception 'cache';end if;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',b,'is_anonymous',false)::text,true);
 if public.z12_test_job(link,'status')->>'state' is distinct from 'none' then raise exception 'owner';end if;
 perform public.z12_test_job(link,'cancel');
 perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'is_anonymous',false)::text,true);
 update qfixture.customer_workspaces set revision=gen_random_uuid();
 if public.z12_test_job(link,'status')->>'state' is distinct from 'stale' then raise exception 'stale';end if;
 perform public.z12_test_job(link,'request',j);
 result:=qtest.claim();
 update qtest.requests set until_at=now()-interval '1 second';
 if qtest.claim()->>'lease' is not distinct from result->>'lease' then raise exception 'retry';end if;
 update qfixture.job_versions set revision=2;
 if public.z12_test_job(link,'status')->>'state' is distinct from 'stale' then raise exception 'revision';end if;
 perform public.z12_test_job(link,'cancel');
 if exists(select from qtest.requests) then raise exception 'cancel';end if;
end $test$;
select 'passed' queue_test;
rollback;""")
