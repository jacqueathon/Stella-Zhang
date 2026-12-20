-- Run in an isolated database after applying 20261220040000_career_style_responses.sql.
-- Needs two rows in auth.users. All writes are rolled back.
begin;
do $$
declare a uuid; b uuid; seen integer;
begin
  select id into a from auth.users order by id limit 1;
  select id into b from auth.users where id <> a order by id limit 1;
  if a is null or b is null then raise exception 'Need two fixture accounts'; end if;
  if has_table_privilege('anon', 'public.career_style_responses', 'select,insert,update,delete') then raise exception 'anon grants'; end if;
  if has_column_privilege('authenticated', 'public.career_style_responses', 'owner_id', 'insert,update') or
     has_column_privilege('authenticated', 'public.career_style_responses', 'updated_at', 'insert,update') then raise exception 'owner or timestamp is writable'; end if;

  set local role authenticated;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', a)::text, true);
  -- The dashboard upserts without sending owner_id; the default supplies it.
  insert into public.career_style_responses (about, answers) values ('{"name":"A"}', '{"q1":"a"}')
    on conflict (owner_id) do update set about = excluded.about, answers = excluded.answers;
  insert into public.career_style_responses (about, answers, completed_at) values ('{"name":"A2"}', '{"q1":"b"}', now())
    on conflict (owner_id) do update set about = excluded.about, answers = excluded.answers, completed_at = excluded.completed_at;
  select count(*) into seen from public.career_style_responses;
  if seen <> 1 then raise exception 'owner should see exactly one row, saw %', seen; end if;
  if (select answers->>'q1' from public.career_style_responses) <> 'b' then raise exception 'upsert did not update'; end if;
  begin
    insert into public.career_style_responses (answers) values ('[]');
    raise exception 'answers must be an object';
  exception when check_violation or unique_violation then null; end;

  -- A second customer sees and changes nothing that belongs to the first.
  perform set_config('request.jwt.claims', jsonb_build_object('sub', b)::text, true);
  select count(*) into seen from public.career_style_responses;
  if seen <> 0 then raise exception 'another customer can read the row'; end if;
  update public.career_style_responses set answers = '{"q1":"d"}';
  delete from public.career_style_responses;
  insert into public.career_style_responses (answers) values ('{"q2":"c"}');
  select count(*) into seen from public.career_style_responses;
  if seen <> 1 then raise exception 'second customer should have one row of their own'; end if;

  perform set_config('request.jwt.claims', jsonb_build_object('sub', a)::text, true);
  if (select answers->>'q1' from public.career_style_responses) <> 'b' then raise exception 'first row was changed by another customer'; end if;
  delete from public.career_style_responses;
  if exists (select from public.career_style_responses) then raise exception 'owner cannot delete their own answers'; end if;

  reset role;
  set local role anon;
  begin
    perform 1 from public.career_style_responses;
    raise exception 'anonymous read allowed';
  exception when insufficient_privilege then null; end;
  reset role;
end;
$$;
rollback;
