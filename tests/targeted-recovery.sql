-- Run as operator in a disposable test DB or transaction. Fixture must never persist.
begin;
do $$
declare
 d date:=(select (boundary-interval '1 month'+interval '14 days')::date from hs_recovery.clock);
 input jsonb;
begin
 if has_function_privilege('anon','public.hs_recovery_status_v1()','execute')
 or has_function_privilege('authenticated','public.hs_recovery_append_v1(jsonb)','execute')
 or has_function_privilege('authenticated','public.hs_recovery_plan_v1()','execute')
 or has_schema_privilege('service_role','hs_recovery','usage') then raise exception 'Unexpected grants'; end if;
 input:=jsonb_build_object('provider','New-Grad-Positions','cutoff',d,'observed',d,'revision',repeat('1',40),
 'rows',(select jsonb_agg(jsonb_build_object('company',c,'locations',array[l],'title','Marketing Analyst',
 'url','https://example.org/jobs/fixture','reported',day,'id',gen_random_uuid()))
 from (values ('Rivian','Irvine, CA',d),('Rivian','Austin, TX',d),
 ('Rivian','Irvine, CA',d+1),('Unknown','Irvine, CA',d)) a(c,l,day)));
 if exists(select from hs_recovery.scans where cutoff=d and provider='New-Grad-Positions') then
   raise exception 'Fixture slot in use. Use a clean test database';
 end if;
 if public.hs_recovery_append_v1(input)<>1 then raise exception 'Filter'; end if;
 if public.hs_recovery_append_v1(input)<>0 then raise exception 'Replay'; end if;
end $$;
select count(*) as fixtures from hs_recovery.finds where url='https://example.org/jobs/fixture';
rollback;
