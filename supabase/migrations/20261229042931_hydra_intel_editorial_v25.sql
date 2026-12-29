-- Operator-only editorial selections. Existing collectors remain the only scheduled writers.
set local lock_timeout='750ms';
create table hydra_intel.lead_links_v25 (
  company_id uuid not null,
  token text not null,
  revision text not null,
  source_url text not null,
  checked_at timestamptz not null default now(),
  primary key(company_id,token),
  check (token ~ '^[0-9a-f]{32}$' and revision ~ '^[0-9a-f]{32}$')
);
create table hydra_intel.pilot_review_v25 (
  company_id uuid primary key,
  employer text not null,
  revision text not null,
  urls text[] not null check (cardinality(urls) between 1 and 2),
  context text not null check (length(context) between 15 and 320),
  question text not null check (length(question) between 10 and 200 and right(question,1)='?'),
  review text not null check (length(review) between 10 and 600),
  checked_at timestamptz not null default now()
);
alter table hydra_intel.lead_links_v25 enable row level security;
alter table hydra_intel.pilot_review_v25 enable row level security;
revoke all on hydra_intel.lead_links_v25,hydra_intel.pilot_review_v25
  from public,anon,authenticated,service_role;

-- Keep links between discovery URLs and reviewed sources private. Title matches
-- are only triage hints. One article may mention more than one employer.
create view hydra_intel.inbox_v25 with (security_invoker=true) as
with leads as (
  select p.*,md5(p.url) token,
    md5(jsonb_build_array(p.channel,p.published,p.headline,p.reason)::text) revision,
    lower(btrim(regexp_replace(p.headline,'[^[:alnum:]]+',' ','g'))) h
  from hydra_intel.pending_v24 p
), grouped as (
  select l.*,row_number() over(partition by company_id,h order by
      (channel in ('filing','article','investor_relations')) desc,published desc nulls last,url) seq
  from leads l
)
select g.company_id,g.employer,g.token,g.revision,g.published,g.channel,g.reason,g.headline,
  case
    when e.url is not null then 'linked_source'
    when reason in ('disputed_claim','conflicting_reports') then 'conflict'
    when reason='invalid_or_outside_window' or g.published is null
      or g.published !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      or g.published < to_char((now() at time zone 'UTC')::date-730,'YYYY-MM-DD')
      or g.published > to_char((now() at time zone 'UTC')::date,'YYYY-MM-DD') then 'date_check'
    when reason in ('parent_company','check_employer') then 'identity_check'
    when channel='filing' then 'filing_check'
    when h ~ '\m(layoffs?|restructuring|lawsuits?|fraud|bankruptcy|foreclosure|shutdown|alleged|alleges|closures?|recall|cuts|cutting|investigation|sues|sued|dispute|probe|delays?|breach)\M' then 'sensitive_check'
    when seq>1 and length(h)>20 then 'repeated_title'
    when h ~ '\m(tokenized stock|token price|stock price|buy or sell|price target|stock forecast|stock prediction)\M' then 'market_commentary'
    when channel in ('article','investor_relations','press_release','fact') then 'source_check'
    else 'news_check'
  end as review_lane
from grouped g
join public.companies c on c.id=g.company_id and c.name=g.employer
left join hydra_intel.lead_links_v25 l on l.company_id=g.company_id
  and l.token=g.token and l.revision=g.revision
left join hydra_intel.evidence_v24 e on e.company_id=g.company_id and e.url=l.source_url
  and e.employer=g.employer and e.website=c.website
  and e.published between (now() at time zone 'UTC')::date-730 and (now() at time zone 'UTC')::date;

-- Only source, metric or interpretation changes require another editorial pass.
-- Advert counts, job-title groups and upstream timestamps refresh independently.
create view hydra_intel.review_input_v25 with (security_invoker=true) as
select b.*, md5(jsonb_build_array(b.draft->'updates',b.draft->'timeline',
  b.draft->'hypothesis',b.draft->'alternative',b.draft->'implication',
  b.draft->'financial'->'comparisons')::text) as revision
from hydra_intel.briefs_v24 b;

create view hydra_intel.briefs_v25 with (security_invoker=true) as
select b.company_id,b.employer,b.built_at,
  b.draft || jsonb_build_object('pilot_review',
    case when b.draft->'pilot'='true' then
      case when gate.ready then
        jsonb_build_object('current',true,'facts',a.facts,'review',r.review,
           'question',r.question,'context',r.context,'checked_at',r.checked_at)
      else jsonb_build_object('current',false) end
    else null end)
  || case when b.draft->'pilot'='true' then
     case when gate.ready
     then jsonb_build_object('question',r.question)
     else jsonb_build_object('hypothesis',null,'alternative',null,'implication',null,'question',null) end
     else '{}'::jsonb end as draft
from hydra_intel.review_input_v25 b
left join hydra_intel.pilot_review_v25 r on r.company_id=b.company_id and r.employer=b.employer
cross join lateral (
  select jsonb_agg(t.item order by ord) facts, count(*) n, count(distinct x.url) unique_n
  from unnest(r.urls) with ordinality x(url,ord)
  join jsonb_array_elements(b.draft->'updates') t(item)
    on t.item->>'url'=x.url and t.item->>'employer'=b.employer
    and (t.item->>'date')::date<=(b.draft->>'as_of')::date
) a
cross join lateral (
  select r.revision=b.revision and b.draft->'fresh'='true'
    and cardinality(r.urls)=a.n and a.n=a.unique_n as ready
) gate;

revoke all on hydra_intel.inbox_v25,hydra_intel.review_input_v25,hydra_intel.briefs_v25
  from public,anon,authenticated,service_role;
