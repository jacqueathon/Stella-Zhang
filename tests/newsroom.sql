-- Run on a fresh installation in isolation. All writes are rolled back.
begin;
do $$
declare editor uuid; item public.newsroom_editions;
begin
  select id into editor from auth.users where email_confirmed_at is not null limit 1;
  if editor is null then raise exception 'Need one confirmed fixture account'; end if;
  if exists(select from public.newsroom_editors) then raise exception 'Use fresh installation';end if;
  insert into public.newsroom_editors values(editor);
  if has_function_privilege('anon','public.newsroom_posts()','execute') or
     has_function_privilege('anon','public.newsroom_save(uuid,integer,date,text,boolean)','execute') or
     has_table_privilege('anon','public.newsroom_editions','select') or
     has_table_privilege('authenticated','public.newsroom_editors','insert,update,delete') or
     has_table_privilege('authenticated','public.newsroom_editions','insert,update,delete')
  then raise exception 'grants'; end if;
  set local role authenticated;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',editor,'is_anonymous',false)::text,true);
  item:=public.newsroom_save(null,0,current_date-1,'# Article',false);
  perform public.newsroom_save(null,0,current_date-1,'# Private',false);
  if not (public.newsroom_posts()->>'editor')::boolean then raise exception 'editor hidden';end if;
  perform public.newsroom_save(item.slug,1,current_date-1,'# Published',true);
  begin
    perform public.newsroom_save(item.slug,1,current_date-1,'# Stale',false);
    raise exception 'stale edit';
  exception when serialization_failure then null;end;
  perform set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","is_anonymous":false}',true);
  if (public.newsroom_posts()->>'editor')::boolean or jsonb_array_length(public.newsroom_posts()->'posts')<>1 or
    public.newsroom_posts()#>>'{posts,0,body}'<>'# Published' then raise exception 'reader'; end if;
  begin
    perform public.newsroom_save(item.slug,2,current_date-1,'# Overwrite',true);
    raise exception 'editor check missing';
  exception when insufficient_privilege then null;end;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',editor,'is_anonymous',true)::text,true);
  if exists(select from public.newsroom_editions) then raise exception 'anonymous login';end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',editor,'is_anonymous',false)::text,true);
  perform public.newsroom_save(item.slug,2,current_date-1,'# Published',false);
  reset role;
  delete from public.newsroom_editors;
  set local role authenticated;
  if exists(select from public.newsroom_editions) then raise exception 'unpublish';end if;
  reset role;
end $$;
select true as newsroom_checks_passed;
rollback;
