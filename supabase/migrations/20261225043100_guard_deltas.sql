-- Planner only. Consumer must revalidate eligibility and obtain its own lease.
create view hs_guard.job_delta with (security_invoker=true) as
select p.*,
 case when p.reason='review_equivalent' then 'hold_equivalent'
      when j.last_seen_at is null or j.last_seen_at<=now()-interval '9 hours' then 'hold_freshness'
      when previous.revision is null then 'first_version'
      else 'changed' end as action,
 previous.revision as prior_revision,
 array_remove(array[
  case when v.title is distinct from previous.title then 'title' end,
  case when v.location is distinct from previous.location then 'location' end,
  case when v.description is distinct from previous.description then 'description' end,
  case when v.facts->'pay' is distinct from previous.facts->'pay' then 'pay' end,
  case when v.facts->'sponsorship' is distinct from previous.facts->'sponsorship' then 'sponsorship' end,
  case when v.facts->'skills' is distinct from previous.facts->'skills' then 'skills' end,
  case when v.facts->'qualifications' is distinct from previous.facts->'qualifications' then 'qualifications' end
 ],null) as changed_fields
from hs_guard.pending p join career_feed.job_versions v using(job_id,revision)
join public.jobs j on j.id=p.job_id
left join lateral (
 select prior.* from career_feed.job_versions prior
 where prior.job_id=p.job_id and prior.revision<p.revision order by prior.revision desc limit 1
) previous on true;

-- Reuse the existing source digest. Scope duplicate checks per employer.
-- No article text, analysis or private user fields copied.
create view hs_guard.article_delta with (security_invoker=true) as
with articles as (
 select id,company_id,sha,collected,analysed is not null or draft is not null as processed,
 bool_or(analysed is not null or draft is not null) over(partition by company_id,sha) as covered,
 row_number() over(partition by company_id,sha order by id) as position
 from atlas_articles.sources
 where company_id is not null and nullif(sha,'') is not null and length(btrim(body))>0
)
select id,company_id,collected,case when covered or position>1 then 'hold_equivalent' else 'review_article' end as action
from articles where not processed;
revoke all on hs_guard.job_delta,hs_guard.article_delta from public,anon,authenticated,service_role;
