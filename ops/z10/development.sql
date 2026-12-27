-- Owner read only. One deterministic development listing per employer.
-- Keep snapshots private. The same rows must feed both comparison arms.
with chosen as materialized (
 select distinct on (company_id) company_id,job_id,revision
 from z2_v95.jobs order by company_id,observed desc,job_id
), facts as (
 select company_id, published::date dt, input topic,scope,fact,url,'context' origin
 from z2_v95.context where not historical_only
 union all
 select company_id,source_date,topic,scope,fact,url,'classified'
 from z2_v95_research.classified where use_limit='dated_context'
 union all
 select company_id,published,topic,scope,fact,url,'watch'
 from z2_watch95.current_context
), events as (
 select distinct on (company_id,split_part(url,'?',1)) *
 from facts where dt between (now() at time zone 'America/Los_Angeles')::date-180
 and (now() at time zone 'America/Los_Angeles')::date and url like 'https://%'
 order by company_id,split_part(url,'?',1),dt desc,origin,fact
)
select j.company_id,j.job_id,j.revision,j.title,j.employer,j.location,j.url,j.observed,
 (now() at time zone 'America/Los_Angeles')::date as_of,j.body,
 coalesce((select jsonb_agg(to_jsonb(e) order by dt desc,url) from events e
 where e.company_id=j.company_id),'[]'::jsonb) events,
 (select q.question from z2_v95.questions q where q.company_id=j.company_id
 order by q.observed desc,q.question limit 1) question,
 (select jsonb_agg(to_jsonb(h) order by day) from (
 select day,ads from z2_v95.days d where d.company_id=j.company_id
 and d.inferred_function=j.inferred_function and d.inferred_function<>'unknown'
 and day between (now() at time zone 'America/Los_Angeles')::date-14
 and (now() at time zone 'America/Los_Angeles')::date-1
 and exists(select from z2_v95.history_checkpoint where as_of between now()-interval '48 hours' and now())
 order by day desc limit 7) h) department_ads
from chosen join z2_v95.descriptions j using(company_id,job_id,revision)
-- Deliberate contrast cases for manual calibration only.
order by case j.employer when 'Discord' then 1 when 'Vast' then 2
 when 'Liquid I.V.' then 3 else 4 end,j.employer;
