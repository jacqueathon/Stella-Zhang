-- Run as a database administrator after the filter migration.
-- Verify counts independently of pagination and confirm every returned employer qualifies.
do $$
declare
  mode text;
  result jsonb;
  expected bigint;
  brands text[];
begin
  foreach mode in array array['new','any'] loop
    select array_agg(distinct employer) into brands
    from public.atlas_h1b_summary()
    where case mode when 'new' then new_employment else approvals end > 0;
    select count(*) into expected from career_feed.listings where employer = any(brands);
    result := public.explore_h1b_jobs(mode);
    if (result->>'total')::bigint is distinct from expected
      or jsonb_array_length(result->'rows') is distinct from least(20,expected)
      or exists (select from jsonb_array_elements(result->'rows') r
                 where (r->>'employer' = any(brands)) is not true)
    then raise exception 'Incorrect H-1B filter results for %',mode;
    end if;
  end loop;
  if public.explore_h1b_jobs('unknown')->>'total' is distinct from '0'
    or has_function_privilege('anon','public.explore_h1b_jobs(text,text,text,text,integer)','execute')
  then raise exception 'Unexpected filter or anonymous access';
  end if;
end $$;
