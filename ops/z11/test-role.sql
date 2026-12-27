-- Run after the fixture and the role migration in the same rollback-only test.
do $roles$
declare
  u uuid:='11111111-1111-4111-8111-111111111111';
  j text:='33333333-3333-4333-8333-333333333333';
  h text:=encode(sha256(convert_to('Example posting','UTF8')),'hex');
  candidate uuid;
  result jsonb;
begin
  if has_function_privilege('anon','public.z11_role_beta(text,text)','execute')
    or has_function_privilege('authenticated','z11_private.release_role(uuid,text)','execute')
    or has_table_privilege('authenticated','z11_private.role_cards','select')
    then raise exception 'client permissions'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'is_anonymous',false)::text,true);
  insert into z11_private.role_cards(listing_id,revision,employer,title,description_sha256,context,strategy,question)
    values(j::uuid,1,'Example','Analyst',h,'Example guidance for a fictional analyst role.',
      'Bring an example of a dashboard.','What do you measure?') returning id into candidate;
  if public.z11_role_beta(null,null)->>'roles' is not null then raise exception 'unreleased'; end if;
  if not z11_private.release_role(candidate,'test') then raise exception 'approval'; end if;
  set local role authenticated;
  if public.z11_role_beta(j,h) is not null then raise exception 'no consent'; end if;
  if public.z11_role_beta(null,null)#>>'{roles,0,id}' is distinct from j then raise exception 'listing'; end if;
  perform public.z11_reading_consent(true);
  result:=public.z11_role_beta(j,h);
  if result->>'scope' is distinct from 'role' or result->>'owner_id' is distinct from u::text
    or result->>'question' is distinct from 'What do you measure?' or result ? 'fit'
    then raise exception 'wrong output'; end if;
  if public.z11_role_beta(j,repeat('0',64)) is not null then raise exception 'stale client'; end if;
  reset role;
  update z11_fixture.job_versions set revision=2;
  if public.z11_role_beta(j,h) is not null then raise exception 'stale server'; end if;
  update z11_fixture.job_versions set revision=1;
  update z11_test_private.settings set serving=false;
  if public.z11_role_beta(j,h) is not null then raise exception 'kill switch'; end if;
  update z11_test_private.settings set serving=true;
  perform public.z11_reading_consent(false);
  if public.z11_role_beta(j,h) is not null then raise exception 'withdrawal'; end if;
end $roles$;
