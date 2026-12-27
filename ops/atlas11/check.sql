-- Private owner test. Always rolls back. Run immediately after install.
begin;
do $$
declare p jsonb; a jsonb; b jsonb;
begin
 if has_function_privilege('anon','public.atlas11_activity(jsonb)','execute') or
    has_function_privilege('authenticated','public.atlas11_activity(jsonb)','execute') or
    not has_function_privilege('service_role','public.atlas11_activity(jsonb)','execute')
 then raise exception 'Unexpected role access'; end if;
 select jsonb_build_object('run','0-1','mode','full','sources','{"wire":"read"}'::jsonb,
  'rows',jsonb_agg(jsonb_build_object('employer',employer,'pages',1,'state','ok',
  'items',jsonb_build_array(jsonb_build_object('url','https://'||host||'/test/atlas-fixture','title','Fixture','kind','news'),
  jsonb_build_object('url','https://example.invalid/test','title','Wrong host','kind','news')),
  'social','[]'::jsonb))) into p from atlas11.panel;
 a:=public.atlas11_activity(p);
 if (a->>'inserted')::int<>95 or public.atlas11_activity(p)<>a then raise exception 'Host check or retry failure'; end if;
 b:=public.atlas11_activity(p||'{"run":"0-2"}');
 if (b->>'inserted')::int<>0 then raise exception 'Duplicate'; end if;
 begin
  perform public.atlas11_activity((p||'{"run":"0-3"}') #- '{rows,0}');
  raise exception 'Accepted partial registry';
 exception when others then if sqlerrm<>'Bad envelope' then raise; end if; end;
end $$;
select 'passed' checks;
rollback;
