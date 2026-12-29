-- Private, separately approved V3 copy. No automatic promotion from drafts or V2.6.
set local lock_timeout='750ms';

-- Limit the exact JSON vocabulary at write time, including every nested field.
-- A later addition to an editorial input must never silently reach readers.
create function hydra_intel.valid_edition_v30(e jsonb)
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
  if jsonb_array_length(e->'facts') not between 2 and 3 or jsonb_array_length(e->'hypotheses')<>2 then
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
     jsonb_typeof(chart->'yoy') is distinct from 'string' or
     jsonb_typeof(chart->'bars') is distinct from 'array' or not chart ? 'extra' or
     (chart->'extra'<>'null' and (jsonb_typeof(chart->'extra')<>'string' or chart->>'extra' !~ '^https://'))
  then return false; end if;
  if jsonb_array_length(chart->'bars')<>6 then return false; end if;
  for item in select value from jsonb_array_elements(chart->'bars') loop
    if jsonb_typeof(item)<>'object' or item-array['quarter','value','label','url']<>'{}' or
       jsonb_typeof(item->'quarter') is distinct from 'string' or jsonb_typeof(item->'label') is distinct from 'string' or
       jsonb_typeof(item->'value') is distinct from 'number' or jsonb_typeof(item->'url') is distinct from 'string' or
       item->>'url' !~ '^https://' then return false; end if;
  end loop;
  return true;
end $fn$;
revoke all on function hydra_intel.valid_edition_v30(jsonb) from public, anon, authenticated, service_role;

create table hydra_intel.edition_v30 (
  company_id uuid primary key,
  employer text unique not null,
  revision text not null,
  urls text[] not null,
  context text not null,
  question text not null,
  checked_at timestamptz not null,
  edition jsonb not null check (hydra_intel.valid_edition_v30(edition) and edition->>'employer'=employer)
);
alter table hydra_intel.edition_v30 enable row level security;
revoke all on hydra_intel.edition_v30 from public,anon,authenticated,service_role;

-- The approved analysis stays dated. Only the listing mix and count roll forward.
-- Bind the release to the reviewed employer, evidence, sources and editorial sign-off.
create function hydra_intel.read_pilot_v30()
returns setof jsonb language sql stable security definer set search_path='' rows 10
begin atomic
  with approved as materialized (
    select l.employer, l.edition, b.draft as d
    from hydra_intel.edition_v30 l
    join hydra_intel.pilot_review_v25 r
      using (company_id,employer,revision,urls,context,question,checked_at)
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
end;

create function public.hydra_pilot_briefs_v30()
returns setof jsonb language sql stable security invoker set search_path='' rows 10
begin atomic
  select * from hydra_intel.read_pilot_v30();
end;

revoke all on function hydra_intel.read_pilot_v30(), public.hydra_pilot_briefs_v30()
  from public, anon, authenticated, service_role;
grant execute on function hydra_intel.read_pilot_v30(), public.hydra_pilot_briefs_v30()
  to authenticated;
