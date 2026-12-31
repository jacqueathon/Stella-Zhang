-- During the pilot, every current, reviewed edition is available to guests.
-- Chart coverage groups the picker only. Keep release checks on exact detail reads.
create or replace function public.hissy_company_reports(p_employer text default null)
returns setof jsonb language sql stable security definer set search_path = '' as $$
  with feed as materialized (
    select payload, greatest(2027,extract(year from (refreshed at time zone 'America/Los_Angeles'
      + interval '3 months'))::integer) as display_year
    from atlas_auto.latest
    where refreshed between now()-interval '72 hours' and now()
      and (payload->>'as_of')::timestamptz between now()-interval '72 hours' and now()
  ), forecasts as materialized (
    select v->>'employer' employer, jsonb_build_object('year', display_year,
      'as_of',payload->>'as_of', 'probabilities',jsonb_agg(v->'probability' order by v->>'quarter')) as forecast
    from feed cross join lateral jsonb_array_elements(payload->'rows') x(v)
    where v->'year'=to_jsonb(display_year) and v->'quarter' in ('1','2','3','4')
      and jsonb_typeof(v->'probability')='number' and (v->>'probability')::numeric between 0 and 1
      and jsonb_typeof(v->'samples')='number' and v->>'samples' ~ '^[1-9][0-9]*$'
      and v->>'validation' in ('experimental','prospective-v1')
      and length(v->>'employer') between 1 and 160
      and (v->>'issued_at')::timestamptz <= (payload->>'as_of')::timestamptz
      and (p_employer is null or v->>'employer'=p_employer)
    group by v->>'employer',display_year,payload->>'as_of'
    having count(*)=4 and count(distinct v->>'quarter')=4
  ), released as materialized (
    select l.employer,l.company_id,l.edition e,l.revision,true pilot
    from hydra_intel.edition_v30 l join public.companies c on c.id=l.company_id and c.name=l.employer
    where p_employer is null or l.employer=p_employer
    union all
    select l.employer,l.company_id,l.edition,l.revision,false
    from hydra_intel.rollout_v30 l join public.companies c
      on c.id=l.company_id and c.name=l.employer and c.website=l.website
    where p_employer is null or l.employer=p_employer
  ), candidates as materialized (
    select r.* from released r where r.employer=p_employer and r.e->>'employer'=r.employer
  ), reviewed as materialized (
    select l.employer,l.e,t.draft d from candidates l
    join hydra_intel.edition_v30 original using(company_id,employer,revision)
    join hydra_intel.pilot_review_v25 r using(company_id,employer,revision,urls,context,question,checked_at)
    cross join lateral (select draft from hydra_intel.briefs_v25 b
      where b.company_id=l.company_id and b.employer=l.employer limit 1) t
    where l.pilot and t.draft->'pilot'='true' and t.draft#>'{pilot_review,current}'='true'
    union all
    select l.employer,l.e,b.draft from candidates l
    cross join lateral (select draft,revision from hydra_intel.review_input_v25 t
      where t.company_id=l.company_id and t.employer=l.employer limit 1) b
    where not l.pilot and b.revision=l.revision and b.draft->'pilot'='false'
      and hydra_intel.chart_matches_v30(l.e->'chart',b.draft->'revenue_series')
  ), approved as materialized (
    select * from reviewed where d->'fresh'='true' and jsonb_typeof(d->'openings')='number'
      and d->>'openings' ~ '^[0-9]{1,7}$' and jsonb_typeof(d->'departments')='object'
      and (d->>'hiring_at')::timestamptz between now()-interval '36 hours' and now()
  ), ready as materialized (
    select a.*, groups.totals
    from approved a
    cross join lateral (
    select jsonb_object_agg(k,v) totals,
      sum(case when jsonb_typeof(v)='number' and v::text ~ '^[0-9]{1,7}$' then v::int end) n,
      bool_and(k in ('analytics','design','engineering','facilities','finance','IT and security',
        'laboratory','legal','marketing','operations','people','product','project management',
        'sales','support','unknown') and jsonb_typeof(v)='number' and v::text ~ '^[0-9]{1,7}$') valid
    from jsonb_each(d->'departments') g(k,v)
  ) groups
  where groups.valid and groups.n=(d->>'openings')::int
  ), directory as (
    select coalesce(r.employer,f.employer) employer, r.employer is not null has_report,
      coalesce(jsonb_array_length(r.e#>'{chart,bars}')=6 and jsonb_array_length(r.e->'facts')>=2,false) featured
    from released r full join forecasts f using(employer)
  )
  select case when p_employer is null then
    jsonb_build_object('employer',companies.employer,'report',companies.has_report,'featured',companies.featured,
      'outlook',f.forecast is not null)
  else
    jsonb_build_object('employer',companies.employer,'forecast',f.forecast,
      'report',case when a.employer is not null then jsonb_build_object(
    'employer',a.employer,'hiring_at',d->>'hiring_at','openings',d->'openings',
    'departments',a.totals,
    'edition', jsonb_build_object(
      'employer',a.employer,'as_of',e->>'as_of','lead',e->>'lead',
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
  ) end)
  end
  from directory companies left join ready a using(employer) left join forecasts f using(employer)
  where p_employer is null or (companies.employer=p_employer and
    (a.employer is not null or f.forecast is not null))
  order by (companies.employer='SpaceX') desc,(f.forecast is not null) desc,lower(companies.employer)
$$;
revoke all on function public.hissy_company_reports(text) from public, anon, authenticated;
grant execute on function public.hissy_company_reports(text) to anon;
notify pgrst, 'reload schema';
