-- Add the other reviewed editions independently. The ten pilot approvals and
-- their RPC stay intact for existing clients. No schedulers or changes to inputs.
set local lock_timeout='750ms';

-- Limit the exact JSON vocabulary at write time, including every nested field.
-- A later addition to an editorial input must never silently reach readers.
create function hydra_intel.valid_rollout_v30(e jsonb)
returns boolean language plpgsql immutable strict security invoker set search_path='' as $fn$
declare
  item jsonb;
  chart jsonb := e->'chart';
  field text;
begin
  if jsonb_typeof(e)<>'object' or
    e-array['employer','as_of','lead','facts','chart','reading','hypotheses','work','question']<>'{}' or
    jsonb_typeof(e->'facts') is distinct from 'array' or
    jsonb_typeof(e->'hypotheses') is distinct from 'array' or chart is null then return false; end if;
  foreach field in array array['employer','as_of','lead','reading','work','question'] loop
    if jsonb_typeof(e->field) is distinct from 'string' or e->>field !~ '[^[:space:]]' then return false; end if;
  end loop;
  if jsonb_array_length(e->'facts') not between 1 and 3 or jsonb_array_length(e->'hypotheses') not in (0,2) then
    return false;
  end if;
  for item in select value from jsonb_array_elements(e->'facts') loop
    if jsonb_typeof(item)<>'object' or item-array['title','date','fact','url']<>'{}' or
       not item ?& array['title','date','fact','url'] or item->>'url' !~ '^https://' or
       exists(select 1 from jsonb_each(item) where jsonb_typeof(value)<>'string' or value#>>'{}' !~ '[^[:space:]]')
    then return false; end if;
  end loop;
  for item in select value from jsonb_array_elements(e->'hypotheses') loop
    if jsonb_typeof(item)<>'object' or item-array['title','body']<>'{}' or
       not item ?& array['title','body'] or
       exists(select 1 from jsonb_each(item) where jsonb_typeof(value)<>'string' or value#>>'{}' !~ '[^[:space:]]')
    then return false; end if;
  end loop;
  if chart='null' then return true; end if;
  if jsonb_typeof(chart)<>'object' or chart-array['unit','yoy','bars','extra']<>'{}' or
     jsonb_typeof(chart->'unit') is distinct from 'string' or
     jsonb_typeof(chart->'yoy') is distinct from 'string' or chart->>'yoy' !~ '^[+-][0-9]+[.][0-9]%$' or
     jsonb_typeof(chart->'bars') is distinct from 'array' or not chart ? 'extra' or
     (chart->'extra'<>'null' and (jsonb_typeof(chart->'extra')<>'string' or chart->>'extra' !~ '^https://'))
  then return false; end if;
  if jsonb_array_length(chart->'bars')<>6 or chart->>'unit'<>'US$ millions' or chart->'extra'<>'null' then return false; end if;
  for item in select value from jsonb_array_elements(chart->'bars') loop
    if jsonb_typeof(item)<>'object' or item-array['quarter','value','label','url']<>'{}' or
       jsonb_typeof(item->'quarter') is distinct from 'string' or jsonb_typeof(item->'label') is distinct from 'string' or
       jsonb_typeof(item->'value') is distinct from 'number' or jsonb_typeof(item->'url') is distinct from 'string' or
       (item->>'value')::numeric<=0 or item->>'url' !~ '^https://' then return false; end if;
  end loop;
  return true;
end $fn$;
revoke all on function hydra_intel.valid_rollout_v30(jsonb) from public, anon, authenticated, service_role;

create table hydra_intel.rollout_v30 (
  company_id uuid primary key,
  employer text unique not null,
  website text not null,
  revision text not null,
  edition jsonb not null check (hydra_intel.valid_rollout_v30(edition) and edition->>'employer'=employer)
);
alter table hydra_intel.rollout_v30 enable row level security;
revoke all on hydra_intel.rollout_v30 from public,anon,authenticated,service_role;

-- The V2.5 revision covers the timeline, updates, comparisons and interpretation.
-- Also bind the six reported revenue bars to the verified filing series itself.
create function hydra_intel.chart_matches_v30(chart jsonb, series jsonb)
returns boolean language sql stable strict security invoker set search_path=''
begin atomic
  select case when chart='null' then series='[]'
    else jsonb_array_length(series)=6 and chart->>'unit'='US$ millions'
      and chart->'extra'='null'
      and (select bool_and(coalesce(
        q->>'method'='reported' and b->>'url'=q#>>'{links,0,url}'
        and (b->>'value')::numeric*1000000=(q->>'value')::numeric
        and b->>'label'=round((b->>'value')::numeric,1)::text
        and b->>'quarter'=to_char((q->>'end')::date,'Mon YY'),false))
        from jsonb_array_elements(series) with ordinality src(q,i)
        cross join lateral (select chart->'bars'->(i-1)::int) bar(b))
      and replace(chart->>'yoy','%','')::numeric = round(
        100*((series#>>'{5,value}')::numeric-(series#>>'{1,value}')::numeric)
          /nullif((series#>>'{1,value}')::numeric,0),1)
    end;
end;
revoke all on function hydra_intel.chart_matches_v30(jsonb,jsonb) from public,anon,authenticated,service_role;

-- NULL requests just the released names. Never return a draft, a list of full
-- reports, or a near match. A changed or stale employer fails independently.
create function hydra_intel.read_company_v30(p_employer text)
returns setof jsonb language plpgsql stable security definer set search_path='' rows 1 as $fn$
begin
  if auth.uid() is null or coalesce(auth.jwt()->>'is_anonymous','false')<>'false' then return; end if;
  if p_employer is null then
    return query
      select jsonb_build_object('employer', x.employer)
      from (
        select e.employer from hydra_intel.edition_v30 e
        join public.companies c on c.id=e.company_id and c.name=e.employer
        union
        select r.employer from hydra_intel.rollout_v30 r
        join public.companies c on c.id=r.company_id and c.name=r.employer and c.website=r.website
      ) x order by lower(x.employer),x.employer;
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

create function public.hydra_intel_brief_v30(p_employer text)
returns setof jsonb language sql stable security invoker set search_path='' rows 1
begin atomic
  select * from hydra_intel.read_company_v30(p_employer);
end;

revoke all on function hydra_intel.read_company_v30(text), public.hydra_intel_brief_v30(text)
  from public,anon,authenticated,service_role;
grant execute on function hydra_intel.read_company_v30(text), public.hydra_intel_brief_v30(text)
  to authenticated;
