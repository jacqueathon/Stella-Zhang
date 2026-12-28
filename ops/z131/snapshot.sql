-- Owner connector only. One SELECT, no credentials, writes, new schedules or model calls.
with roster as materialized (select * from z2_v95.roster),
jobs as materialized (
 select company_id,job_id,z2_v95.department(title) dept,first_seen_at
 from z2_v95.jobs where first_seen_at<=now() or first_seen_at is null
), groups as (
 select company_id,dept,count(*) ads from jobs group by 1,2
), history as (
 select g.company_id,g.dept,g.ads,
 max(d.ads) filter(where d.day=r.today-7) week_ago,
 max(d.ads) filter(where d.day=r.today-30) month_ago
 from groups g join roster r using(company_id)
 left join z2_v95.days d on d.company_id=g.company_id and d.inferred_function=g.dept
 and d.day in (r.today-7,r.today-30)
 group by 1,2,3
), activity as (
 select company_id,sum(ads) total,jsonb_object_agg(dept,jsonb_strip_nulls(
 jsonb_build_object('ads',ads,'7d',week_ago,'30d',month_ago))) departments
 from history group by 1
), returned as materialized (
 select job_id,company_id from z2_v95.recurrence where reactivations>0
), reposts as materialized (
 select distinct company_id,job_id from z2_v95.possible_reposts
), patterns as (
 select j.company_id,count(*) filter(where j.first_seen_at>=now()-interval '7 days') first_seen_7d,
 count(*) filter(where t.job_id is not null) returned_90d,
 count(*) filter(where p.job_id is not null) possible_reposts_90d
 from jobs j left join returned t using(company_id,job_id)
 left join reposts p using(company_id,job_id) group by 1
), updates as (
 select e.company_id,e.source_day as day,e.topic,e.scope,e.fact,coalesce(e.official_url,e.url) source,
 case when e.topic='leadership' then 'leadership'
 when e.topic in ('results','earnings') then 'financials'
 when e.topic='restructuring' then 'workforce'
 when e.topic in ('footprint','local_expansion') or
 (e.topic='expansion' and e.fact ~* 'opening|facility|factory|campus') then 'facilities'
 when e.topic='contract' and e.fact ~* 'Navy|Air Force|National Reconnaissance Office|government|NASA' then 'government'
 else 'announcements' end channel
 from atlas18.recent e join roster r using(company_id)
 where e.source_day between r.today-120 and r.today and coalesce(e.official_url,e.url) like 'https://%'
), metrics as (
 select distinct on (r.company_id,m.metric) r.company_id,m.metric,m.q,m.amount,m.scope,m.observed_at
 from hs_market.indicator_series m join roster r on r.employer=m.entity
 where m.metric in ('contracts','revenue','research') and m.observed_at<=now()
 and m.q between r.today-270 and r.today and m.q+interval '3 months'<=r.today
 order by r.company_id,m.metric,m.q desc,m.observed_at desc
), prompts as (
 select distinct on (q.company_id,q.topic) q.company_id,q.topic,q.question,q.observed
 from z2_v95.questions q join roster r using(company_id)
 where q.observed between r.today-180 and r.today and q.access='Review'
 and q.published between r.today-365 and r.today
 order by q.company_id,q.topic,q.published desc,q.question
), packets as (
 select r.company_id,r.employer,r.today as_of,a.total,a.departments,p.first_seen_7d,p.returned_90d,p.possible_reposts_90d,
 coalesce((select jsonb_agg(to_jsonb(u)-'company_id' order by day desc,source) from updates u where u.company_id=r.company_id),'[]') events,
 coalesce((select jsonb_agg(to_jsonb(m)-'company_id' order by metric) from metrics m where m.company_id=r.company_id),'[]') metrics,
 coalesce((select jsonb_agg(to_jsonb(x)-'company_id' order by topic) from prompts x where x.company_id=r.company_id),'[]') questions
 from roster r left join activity a using(company_id) left join patterns p using(company_id)
)
select * from packets order by employer;
