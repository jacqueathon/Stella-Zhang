-- Private extension of the daily snapshot. No triggers, scheduled writes or client API.
set local lock_timeout = '750ms';

create table hydra_intel.evidence_v24 (
  company_id uuid not null,
  employer text not null,
  website text not null,
  published date not null,
  kind text not null check (kind in ('results','annual','interim','recurring','contract',
    'product','expansion','funding','workforce','legal','reporting','context','other')),
  source_type text not null check (source_type in ('Company announcement','SEC filing',
    'Partner announcement','Financial report','Reporting','Release notes','Event organiser','Indexed company release')),
  url text not null check (url ~ '^https://([a-zA-Z0-9-]+[.])+[a-zA-Z]{2,}/[^[:space:]<>]+$'
    and length(url) <= 1200 and position(chr(92) in url) = 0),
  fact text not null check (length(btrim(fact)) between 20 and 450 and fact !~ '[[:cntrl:]<>]'),
  reviewed_at timestamptz not null default now(),
  primary key (company_id, url),
  unique (company_id, fact),
  check (published <= (reviewed_at at time zone 'UTC')::date)
);
alter table hydra_intel.evidence_v24 enable row level security;
revoke all on hydra_intel.evidence_v24 from public, anon, authenticated, service_role;

-- Preserve the scope of each figure. Never treat ARR, backlog, interim results
-- or funding as consolidated quarterly revenue. Derive no missing quarters.
create view hydra_intel.revenue_v24 with (security_invoker=true) as
with periods as (
  select f.company_id, f.snapshot, f.employer, f.report,
         (q->>'start')::date as first_day, (q->>'end')::date as last_day,
         q->'metrics'->'revenue' as metric
  from hydra_intel.financial_v22 f
  cross join lateral (
    select q from jsonb_array_elements(f.report->'quarters') q
    order by q->>'end' desc limit 6
  ) latest
  where f.report->>'scope' = 'issuer' and f.employer = f.report->>'name'
), checked as (
  select p.*, lag(last_day) over (partition by company_id order by last_day) as previous_end,
    l.links, l.ok, l.n
  from periods p cross join lateral (
    select jsonb_agg(jsonb_build_object('url', src->>'url', 'label', src->>'filed') order by pos) links,
      count(*) n, bool_and(coalesce(src->>'url' ~ '^https://[^[:space:]]+$'
        and (src->>'filed')::date <= (p.snapshot at time zone 'UTC')::date
        and (pos > 1 or (src->>'filed')::date >= last_day),false)) ok
    from jsonb_array_elements(metric->'sources') with ordinality r(ref,pos)
    cross join lateral (select p.report->'sources'->(r.ref->>'ref')::int as src
                        where (r.ref->>'ref')::int >= 0) s
  ) l
)
select company_id, employer, snapshot,
  jsonb_agg(jsonb_build_object('start',first_day,'end',last_day,'value',metric->'value',
    'method',metric->>'method','links',links) order by last_day) as series
from checked c
group by company_id, employer, snapshot
having count(*) = 6 and bool_and(coalesce(
    last_day - first_day between 79 and 99
    and (previous_end is null or first_day = previous_end + 1)
    and metric->>'unit' = 'USD' and jsonb_typeof(metric->'value') = 'number'
    and (metric->>'value')::numeric >= 0 and ok and n = jsonb_array_length(metric->'sources')
    and ((metric->>'method' = 'reported' and n = 1)
      or (metric->>'method' = 'derived' and n in (2,4)))
    and not exists (select 1 from jsonb_array_elements(c.report->'conflicts') conflict
       where conflict->>'end'=c.last_day::text and coalesce(conflict->>'metric','revenue')='revenue')
  ,false));

-- News and IR candidates are held here for manual checks, never promoted by a keyword.
create view hydra_intel.pending_v24 with (security_invoker=true) as
with inbox as (
  select p.company_id,p.employer,d->>'source' channel,d->>'date' published,
    d->>'url' url,d->>'text' headline,d->>'reason' reason
  from hydra_intel.packets_v21 p cross join lateral jsonb_array_elements(p.review_leads) d
  union all
  select f.company_id,f.employer,'investor_relations',d->>'date',d->>'url',d->>'title','verify_release'
  from hydra_intel.financial_v22 f cross join lateral jsonb_array_elements(f.ir_documents) d
)
select distinct on (i.company_id,i.url) i.*
from inbox i
join public.companies c on c.id=i.company_id and c.name=i.employer
where i.url like 'https://%' and not exists (
  select 1 from hydra_intel.evidence_v24 r where r.company_id=i.company_id
    and r.employer=i.employer and r.website=c.website and r.url=i.url)
order by i.company_id,i.url,(i.reason in ('disputed_claim','conflicting_reports')) desc nulls last,
  i.published desc nulls last, i.channel, i.headline;

-- Only approved, matching evidence reaches a private brief. Exclude stale
-- interpretations and previous prose that could contradict the new evidence.
create view hydra_intel.briefs_v24 with (security_invoker=true) as
with base as (
  select t.company_id,t.employer,t.built_at,t.draft,c.website,
    (now() at time zone 'UTC')::date as today, r.series,
    coalesce(t.built_at between now()-interval '36 hours' and now()
      and (t.draft->>'hiring_at')::timestamptz between now()-interval '36 hours' and now()
      and f.snapshot between now()-interval '36 hours' and now()
      and p.assembled = (t.draft->>'assembled')::timestamptz, false) as fresh
  from hydra_intel.timelines_v23 t
  join public.companies c on c.id=t.company_id and c.name=t.employer
  left join hydra_intel.financial_v22 f on f.company_id=t.company_id and f.employer=t.employer
    and f.snapshot=(t.draft->>'financial_at')::timestamptz
  left join hydra_intel.packets_v21 p on p.company_id=t.company_id and p.employer=t.employer
  left join hydra_intel.revenue_v24 r on r.company_id=f.company_id and r.snapshot=f.snapshot
  where t.draft->>'state'='private_draft' and t.draft->>'employer'=t.employer
)
select b.company_id,b.employer,b.built_at,
  (b.draft - 'summary') || jsonb_build_object(
    'fresh',b.fresh,'updates',coalesce(u.items,'[]'::jsonb),
    'revenue_series',coalesce(b.series,'[]'::jsonb),
    'financial',jsonb_set(b.draft->'financial','{notes}',coalesce((
      select jsonb_agg(note order by pos)
      from jsonb_array_elements_text(b.draft->'financial'->'notes') with ordinality n(note,pos)
      where u.recent is not true or note not like 'No recent corporate development%'
    ),'[]'::jsonb))
  ) || case when not b.fresh or u.hold then
     jsonb_build_object('hypothesis',null,'alternative',null,'implication',null,'question',null)
     else '{}'::jsonb end as draft
from base b
cross join lateral (
  select jsonb_agg(jsonb_build_object('employer',e.employer,'date',e.published,'kind',e.kind,
    'source_type',e.source_type,'url',e.url,'fact',e.fact) order by e.published desc, e.url) items,
    bool_or(e.published>=b.today-180) recent,
    bool_or(e.published>=b.today-180 and e.kind in ('legal','workforce')) hold
  from hydra_intel.evidence_v24 e
  where e.company_id=b.company_id and e.employer=b.employer and e.website=b.website
    and e.published between b.today-730 and b.today
    and not exists (
      select 1 from jsonb_array_elements(b.draft->'timeline') t
      where t->>'type'='event' and lower(trim(t->>'text'))=lower(trim(e.fact))
    )
) u;
revoke all on hydra_intel.revenue_v24, hydra_intel.pending_v24, hydra_intel.briefs_v24
  from public, anon, authenticated, service_role;
