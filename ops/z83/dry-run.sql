-- Owner-only dry run. Never insert an active pointer. Roll back all scratch rows.
begin;
set local lock_timeout='1s';
do $test$
declare item jsonb; n integer; bad jsonb;
begin
 if exists(select 1 from z83_private.live) then raise exception 'Expected release off'; end if;
 select jsonb_build_object('q',w.q,'id',w.id,'fingerprint',r.fingerprint,'approved',true)
 into strict item from atlas83.work w cross join lateral z83_private.inspect_one(w.q,w.id) r
 where w.state='candidate' and r.surface='job' limit 1;
 foreach bad in array array[item||'{"approved":false}'::jsonb,item||'{"fingerprint":"stale"}'::jsonb]
 loop
   begin
     perform z83_private.stage('qa-negative','rollback test',jsonb_build_array(item,bad));
     raise exception 'Expected batch rejection';
   exception when raise_exception then
     if sqlerrm<>'Unapproved, changed or ineligible selection' then raise; end if;
   end;
   if exists(select 1 from z83_private.batches where batch='qa-negative') then raise exception 'partial batch'; end if;
 end loop;
 begin
   perform z83_private.stage('qa-duplicate','rollback test',jsonb_build_array(item,item));
   raise exception 'Expected duplicate rejection';
 exception when unique_violation then null;
 end;
 n:=z83_private.stage('qa-rollback','rollback test',jsonb_build_array(item));
 if n<>1 or (select count(*) from z83_private.items where batch='qa-rollback')<>1 then raise exception 'Bad staging'; end if;
 if exists(select 1 from z83_private.live) then raise exception 'Unexpected publication'; end if;
end $test$;
set local role authenticated;
set local request.jwt.claims='{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}';
select public.atlas_published_v1('qa-rollback','job','test') is null as disabled;
rollback;

begin read only;
select r,has_schema_privilege(r,'z83_private','usage') private_schema,has_function_privilege(r,'z83_private.switch_batch(text)','execute') can_switch,has_function_privilege(r,'z83_private.stage(text,text,jsonb)','execute') can_stage,has_function_privilege(r,'public.atlas_published_v1(text,text,text)','execute') can_read,has_table_privilege(r,'z83_private.items','select') direct_access from unnest(array['anon','authenticated','service_role'])r;
set local role authenticated;set local request.jwt.claims='{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}';select auth.uid() is not null test_identity,public.atlas_published_v1('test-off','company','Example') is null company_off,public.atlas_published_v1('test-off','job','invalid') is null job_off,public.atlas_published_v1(null,null,null) is null invalid_off;
rollback;
