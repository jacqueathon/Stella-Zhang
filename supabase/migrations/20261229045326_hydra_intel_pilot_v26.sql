-- A review is private until an operator releases this exact edition.
set local lock_timeout='750ms';
create table hydra_intel.pilot_release_v26 (
  company_id uuid primary key,
  employer text unique not null,
  revision text not null,
  urls text[] not null,
  context text not null,
  question text not null,
  checked_at timestamptz not null
);
alter table hydra_intel.pilot_release_v26 enable row level security;
revoke all on hydra_intel.pilot_release_v26 from public,anon,authenticated,service_role;

-- The V2.5 view checks identity, evidence, selected sources and snapshot clocks.
-- Bind its review to an explicit release. Rebuild each nested object so additions
-- to private records cannot silently become part of the student response.
create function hydra_intel.read_pilot_v26()
returns setof jsonb language sql stable security definer set search_path='' rows 10
begin atomic
  with approved as materialized (
    select r.employer, r.context, r.question, b.draft as d
    from hydra_intel.pilot_release_v26 l
    join hydra_intel.pilot_review_v25 r
      using (company_id,employer,revision,urls,context,question,checked_at)
    -- Only evaluate the composed timeline for a released employer.
    cross join lateral (
      select t.draft from hydra_intel.briefs_v25 t
      where t.company_id=l.company_id and t.employer=l.employer
      limit 1
    ) b
    where (select auth.uid()) is not null
      and coalesce((select auth.jwt())->>'is_anonymous','false')='false'
      and b.draft->'pilot'='true' and b.draft->'fresh'='true'
      and b.draft#>'{pilot_review,current}'='true'
      and jsonb_typeof(b.draft->'openings')='number'
      and b.draft->>'openings' ~ '^[0-9]{1,7}$'
      and jsonb_typeof(b.draft->'departments')='object'
      and ((b.draft->>'hypothesis' is null and b.draft->>'alternative' is null)
        or (jsonb_typeof(b.draft->'hypothesis')='string'
          and jsonb_typeof(b.draft->'alternative')='string'
          and b.draft->>'hypothesis' ~ '[^[:space:]]'
          and b.draft->>'alternative' ~ '[^[:space:]]'))
  )
  select jsonb_build_object(
    'employer', a.employer, 'context', a.context, 'question', a.question,
    'hiring_at', d->>'hiring_at', 'openings', d->'openings', 'departments', groups.totals,
    'hypothesis', d->>'hypothesis', 'alternative', d->>'alternative',
    'facts', (select jsonb_agg(jsonb_build_object(
        'date', item->>'date', 'fact', item->>'fact',
        'source_type', item->>'source_type', 'url', item->>'url') order by pos)
      from jsonb_array_elements(d#>'{pilot_review,facts}') with ordinality f(item,pos))
  )
  from approved a
  cross join lateral (
    select jsonb_object_agg(k,v) totals,
      sum(case when jsonb_typeof(v)='number' and v::text ~ '^[0-9]{1,7}$' then v::int end) n,
      bool_and(k in ('analytics','design','engineering','facilities','finance','IT and security',
        'laboratory','legal','marketing','operations','people','product','project management',
        'sales','support','unknown') and jsonb_typeof(v)='number' and v::text ~ '^[0-9]{1,7}$') valid
    from jsonb_each(d->'departments') g(k,v)
  ) groups
  where groups.valid and groups.n=(d->>'openings')::int;
end;

-- PostgreSQL binds the private function when parsing the SQL-standard body.
-- Callers need no USAGE on hydra_intel and no table grants.
create function public.hydra_pilot_briefs_v26()
returns setof jsonb language sql stable security invoker set search_path='' rows 10
begin atomic
  select * from hydra_intel.read_pilot_v26();
end;

revoke all on function hydra_intel.read_pilot_v26(), public.hydra_pilot_briefs_v26()
  from public, anon, authenticated, service_role;
grant execute on function hydra_intel.read_pilot_v26(), public.hydra_pilot_briefs_v26()
  to authenticated;
