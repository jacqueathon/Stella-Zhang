-- Guests can see only the reviewed SpaceX pilot edition. No company input,
-- account session, directory read, draft payload or underlying table grant.
create function public.hissy_spacex_report()
returns setof jsonb language sql stable security definer rows 1 set search_path = '' as $$
  with approved as materialized (
    select l.edition as e, t.draft as d
    from hydra_intel.edition_v30 l
    join hydra_intel.pilot_review_v25 r
      using (company_id, employer, revision, urls, context, question, checked_at)
    join public.companies c on c.id=l.company_id and c.name=l.employer
    join hydra_intel.briefs_v25 t on t.company_id=l.company_id and t.employer=l.employer
    where l.employer='SpaceX' and l.edition->>'employer'='SpaceX'
      and t.draft->'pilot'='true' and t.draft->'fresh'='true'
      and t.draft #> '{pilot_review,current}'='true'
      and jsonb_typeof(t.draft->'openings')='number'
      and t.draft->>'openings' ~ '^[0-9]{1,7}$'
      and jsonb_typeof(t.draft->'departments')='object'
      and (t.draft->>'hiring_at')::timestamptz between now()-interval '36 hours' and now()
  )
  select jsonb_build_object(
    'employer','SpaceX','hiring_at',d->>'hiring_at','openings',d->'openings',
    'departments',groups.totals,
    'edition', jsonb_build_object(
      'employer','SpaceX','as_of',e->>'as_of','lead',e->>'lead',
      'reading',e->>'reading','work',e->>'work','question',e->>'question',
      'facts',(select jsonb_agg(jsonb_build_object('url',f->>'url','date',f->>'date',
        'title',f->>'title','fact',f->>'fact') order by pos)
        from jsonb_array_elements(e->'facts') with ordinality facts(f,pos)),
      'hypotheses',coalesce((select jsonb_agg(jsonb_build_object(
        'title',h->>'title','body',h->>'body') order by pos)
        from jsonb_array_elements(e->'hypotheses') with ordinality hypotheses(h,pos)), '[]'),
      'chart',case when jsonb_typeof(e->'chart')='object' then jsonb_build_object(
        'unit',e#>>'{chart,unit}','yoy',e#>>'{chart,yoy}','extra',e#>>'{chart,extra}',
        'bars',(select jsonb_agg(jsonb_build_object('quarter',b->>'quarter','value',b->'value',
          'label',b->>'label','url',b->>'url') order by pos)
          from jsonb_array_elements(e#>'{chart,bars}') with ordinality bars(b,pos))
      ) end
    )
  )
  from approved
  cross join lateral (
    select jsonb_object_agg(k,v) totals,
      sum(case when jsonb_typeof(v)='number' and v::text ~ '^[0-9]{1,7}$' then v::int end) n,
      bool_and(k in ('analytics','design','engineering','facilities','finance','IT and security',
        'laboratory','legal','marketing','operations','people','product','project management',
        'sales','support','unknown') and jsonb_typeof(v)='number' and v::text ~ '^[0-9]{1,7}$') valid
    from jsonb_each(d->'departments') g(k,v)
  ) groups
  where groups.valid and groups.n=(d->>'openings')::int
  limit 1
$$;
revoke all on function public.hissy_spacex_report() from public, anon, authenticated;
grant execute on function public.hissy_spacex_report() to anon;
notify pgrst, 'reload schema';
