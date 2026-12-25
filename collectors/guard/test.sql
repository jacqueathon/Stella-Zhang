-- Run as database owner. No changes survive this test.
begin;
set local statement_timeout='12s';
do $test$
declare board jsonb; answer jsonb; payload jsonb;
begin
 if has_function_privilege('authenticated','public.hs_guard_check(jsonb)','execute')
 or has_function_privilege('anon','public.hs_guard_check(jsonb)','execute')
 or has_schema_privilege('authenticated','hs_guard','usage')
 or not has_function_privilege('service_role','public.hs_guard_check(jsonb)','execute')
 then raise exception 'unexpected access'; end if;
 if hs_guard.classify(false,3,false,2)<>'monitor'
 or hs_guard.classify(true,2,false,2)<>'monitor'
 or hs_guard.classify(true,3,false,1)<>'recheck'
 or hs_guard.classify(true,3,true,0)<>'still_listed'
 or hs_guard.classify(true,3,false,2)<>'likely_closed'
 then raise exception 'evidence threshold'; end if;
 if hs_guard.fingerprint('x','y','a   b')<>hs_guard.fingerprint('x','y','a b')
 or hs_guard.fingerprint('x','y','sponsorship')=hs_guard.fingerprint('x','y','no sponsorship')
 or hs_guard.fingerprint('x','y','$30')=hs_guard.fingerprint('x','y','$31')
 or hs_guard.fingerprint('x','y','a')=hs_guard.fingerprint('x','z','a')
 then raise exception 'content identity'; end if;
 if exists(select from hs_guard.job_delta d join (select ref from atlas_v7.tasks union all select ref from atlas_v8.tasks) t
 on t.ref='job:'||d.revision) then raise exception 'queue overlap'; end if;
 board:=public.hs_guard_check()->'boards'->0;
 if board is not null then
  payload:=jsonb_build_object('id',board->>'id','outcome','limited','retry',100000);
  answer:=public.hs_guard_check(payload);
  if answer<>'"limited"' or public.hs_guard_check(payload)<>'"cooldown"' then raise exception 'cooldown'; end if;
 end if;
end $test$;
select 'pass' as guard_tests;
rollback;
