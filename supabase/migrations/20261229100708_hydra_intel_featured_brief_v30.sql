-- Change only the signed-in directory order. Preserve the existing grants,
-- single-company gates, JSON response and alphabetical order after the first row.
set local lock_timeout='750ms';

create or replace function hydra_intel.read_company_v30(p_employer text)
returns setof jsonb language plpgsql stable security definer set search_path='' rows 1 as $fn$
declare
  names text[];
  candidates text[];
  candidate text;
  featured text;
begin
  if auth.uid() is null or coalesce(auth.jwt()->>'is_anonymous','false')<>'false' then return; end if;
  if p_employer is null then
    -- Rank only released editions. Use the same hiring snapshot as the reader.
    -- With equal editorial coverage, prefer more tracked roles, then the name.
    with released as (
      select e.company_id,e.employer,e.edition from hydra_intel.edition_v30 e
      join public.companies c on c.id=e.company_id and c.name=e.employer
      union all
      select r.company_id,r.employer,r.edition from hydra_intel.rollout_v30 r
      join public.companies c on c.id=r.company_id and c.name=r.employer and c.website=r.website
    )
    select array_agg(distinct r.employer),
      array_agg(r.employer order by
      coalesce(jsonb_array_length(r.edition #> '{chart,bars}'),0) desc,
      jsonb_array_length(r.edition->'facts') desc,
      jsonb_array_length(r.edition->'hypotheses') desc,
      case when t.draft->>'openings' ~ '^[0-9]{1,7}$' then (t.draft->>'openings')::int end desc nulls last,
      lower(r.employer),r.employer) filter (where r.employer is not null
        and t.built_at between now()-interval '36 hours' and now())
    into names,candidates
    from released r left join hydra_intel.timelines_v23 t using(company_id,employer);

    -- A non-null lookup always goes straight to the existing exact-name branch.
    -- Check only until a readable brief is found. Never expose a failed brief.
    foreach candidate in array coalesce(candidates, array[]::text[]) loop
      if exists (
        select 1 from hydra_intel.read_company_v30(candidate)
      ) then
        featured := candidate;
        exit;
      end if;
    end loop;

    return query
      select jsonb_build_object('employer', x.employer)
      from unnest(names) x(employer)
      order by (x.employer=featured) desc, lower(x.employer),x.employer;
    return;
  end if;
  if exists(select 1 from hydra_intel.edition_v30 e where e.employer=p_employer) then
    return query select doc from hydra_intel.read_pilot_v30() doc where doc->>'employer'=p_employer;
    return;
  end if;
  return query
  with approved as materialized (
    select l.employer, l.edition, b.draft as d
    from hydra_intel.rollout_v30 l
    join public.companies c on c.id=l.company_id and c.name=l.employer and c.website=l.website
    cross join lateral (
      select t.draft,t.revision from hydra_intel.review_input_v25 t
      where t.company_id=l.company_id and t.employer=l.employer
      limit 1
    ) b
    where l.employer=p_employer and b.revision=l.revision
      and b.draft->'pilot'='false' and b.draft->'fresh'='true'
      and hydra_intel.chart_matches_v30(l.edition->'chart', b.draft->'revenue_series')
      and jsonb_typeof(b.draft->'openings')='number'
      and b.draft->>'openings' ~ '^[0-9]{1,7}$'
      and jsonb_typeof(b.draft->'departments')='object'
  )
  select jsonb_build_object(
    'employer', a.employer, 'edition', a.edition, 'hiring_at', d->>'hiring_at',
    'openings', d->'openings', 'departments', groups.totals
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
end $fn$;
