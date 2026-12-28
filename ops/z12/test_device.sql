-- Rollback-only check after device.sql. Synthetic token is generated in this transaction.
begin;
do $test$
declare secret text:=encode(sha256(convert_to(gen_random_uuid()::text,'UTF8')),'hex');
 result jsonb; job jsonb;
begin
 if exists(select from z12_test_private.device) then raise exception 'Fixture expected'; end if;
 insert into z12_test_private.device(fingerprint,expires_at)
 values(encode(sha256(convert_to(secret,'UTF8')),'hex'),now()+interval '1 hour');
 if has_table_privilege('anon','z12_test_private.requests','select')
   or has_table_privilege('anon','z12_test_private.device','select')
   or has_function_privilege('anon','z12_test_private.claim()','execute')
   or has_function_privilege('anon','z12_test_private.review(uuid,boolean)','execute')
   then raise exception 'Unexpected grants'; end if;
 set local role anon;
 perform set_config('request.headers','{}',true);
 begin
   perform public.z12_test_device('probe');raise exception 'Missing credential accepted';
 exception when insufficient_privilege then null; end;
 perform set_config('request.headers',jsonb_build_object('x-z12-device',repeat('f',64))::text,true);
 begin
   perform public.z12_test_device('probe');raise exception 'Unpaired credential accepted';
 exception when insufficient_privilege then null; end;
 perform set_config('request.headers',jsonb_build_object('x-z12-device',secret)::text,true);
 result:=public.z12_test_device('probe');
 if result->>'paired' is distinct from 'true' or result->>'enabled' is distinct from 'false' then raise exception 'Bad probe'; end if;
 begin
   perform public.z12_test_device('claim');raise exception 'Paused worker could claim';
 exception when insufficient_privilege then null; end;
 reset role;
 if not exists(select from z12_test_private.device where last_seen=now()) then raise exception 'Probe timestamp missing';end if;
 update z12_test_private.device set enabled=true,last_seen=null where singleton;
 set local role anon;
 begin
   perform public.z12_test_device('review');raise exception 'Worker could review';
 exception when insufficient_privilege then null; end;
 if public.z12_test_device('submit',gen_random_uuid(),gen_random_uuid(),null) is distinct from 'false'::jsonb
   then raise exception 'Foreign lease accepted'; end if;
 reset role;
 perform set_config('request.jwt.claims',jsonb_build_object('sub','11111111-1111-4111-8111-111111111111','is_anonymous',false)::text,true);
 set local role authenticated;
 perform public.z12_test_job('https://example.test/job','request','33333333-3333-4333-8333-333333333333');
 reset role;
 set local role anon;
 job:=public.z12_test_device('claim');
 if job#>>'{input,skills}' is distinct from 'SQL' or public.z12_test_device('claim') is not null
 then raise exception 'Lease failure';end if;
 if public.z12_test_device('submit',(job->>'id')::uuid,(job->>'lease')::uuid,
   '{"fit":"SQL","strategy":"Show a query","question":"Which measure?"}'::jsonb)
   is distinct from 'true'::jsonb then raise exception 'Submission failed';end if;
 reset role;
 if not exists(select from z12_test_private.requests where state='review' and reviewed_at is null)
 then raise exception 'Approval boundary failed';end if;
 if not exists(select from z12_test_private.device where last_seen=now()) then raise exception 'Claim timestamp missing';end if;
 update z12_test_private.device set expires_at=now()-interval '1 second' where singleton;
 set local role anon;
 begin
   perform public.z12_test_device('probe');raise exception 'Expired credential accepted';
 exception when insufficient_privilege then null; end;
 reset role;
end $test$;
select 'passed' device_test;
rollback;
