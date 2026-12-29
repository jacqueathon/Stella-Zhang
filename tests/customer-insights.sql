-- Run in an isolated database after 20261229230000_customer_insights.sql.
-- Needs two rows in auth.users. All writes are rolled back.
begin;
do $$
declare a uuid; b uuid; seen integer; bad text;
begin
  select id into a from auth.users order by id limit 1;
  select id into b from auth.users where id <> a order by id limit 1;
  if a is null or b is null then raise exception 'Need two fixture accounts'; end if;
  if has_table_privilege('anon', 'public.customer_insights', 'select,insert,update,delete') then raise exception 'anon grants'; end if;
  if has_column_privilege('authenticated', 'public.customer_insights', 'owner_id', 'insert,update') or
     has_column_privilege('authenticated', 'public.customer_insights', 'updated_at', 'insert,update') then raise exception 'owner or timestamp is writable'; end if;

  set local role authenticated;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', a)::text, true), set_config('request.jwt.claim.sub', a::text, true);
  -- Sign-up saves the resume part, then the dashboard saves the questionnaire part.
  insert into public.customer_insights (years_experience, top_industry, industry_history, current_location, recent_titles, phone, linkedin_url, resume_scanned_at)
    values (5.3, 'Technology', '[{"industry":"Technology","months":40,"jobs":2,"relevance":"direct","why":"x"}]', 'Irvine, CA', '["Analyst"]', '+19495550100', 'https://www.linkedin.com/in/example', now())
    on conflict (owner_id) do update set years_experience = excluded.years_experience;
  insert into public.customer_insights (personality_type, personality_scores, job_types, personality_at) values ('The Analyst', '{"energy":-0.5}', '["Data & business analytics"]', now())
    on conflict (owner_id) do update set personality_type = excluded.personality_type, personality_scores = excluded.personality_scores, job_types = excluded.job_types, personality_at = excluded.personality_at;
  if (select count(*) from public.customer_insights where top_industry = 'Technology' and personality_type = 'The Analyst') <> 1 then raise exception 'one part overwrote the other'; end if;
  foreach bad in array array[
    'update public.customer_insights set years_experience = 200', 'update public.customer_insights set phone = ''call me''',
    'update public.customer_insights set linkedin_url = ''https://example.com/in/a''', 'update public.customer_insights set industry_history = ''{}''',
    'update public.customer_insights set personality_scores = ''[]'''] loop
    begin execute bad; raise exception 'accepted: %', bad; exception when check_violation then null; end;
  end loop;

  -- A second customer sees and changes nothing that belongs to the first.
  perform set_config('request.jwt.claims', jsonb_build_object('sub', b)::text, true), set_config('request.jwt.claim.sub', b::text, true);
  select count(*) into seen from public.customer_insights;
  if seen <> 0 then raise exception 'another customer can read the row'; end if;
  update public.customer_insights set top_industry = 'x';
  delete from public.customer_insights;
  insert into public.customer_insights (top_industry) values ('Education');
  begin
    execute format('insert into public.customer_insights (owner_id) values (%L)', a);
    raise exception 'owner was accepted';
  exception when insufficient_privilege then null; end;

  perform set_config('request.jwt.claims', jsonb_build_object('sub', a)::text, true), set_config('request.jwt.claim.sub', a::text, true);
  if (select top_industry from public.customer_insights) <> 'Technology' then raise exception 'first row was changed by another customer'; end if;
  reset role;
  delete from auth.users where id = a;
  if exists (select from public.customer_insights where owner_id = a) then raise exception 'row outlived the account'; end if;
  raise notice 'customer_insights checks passed';
end;
$$;
rollback;
