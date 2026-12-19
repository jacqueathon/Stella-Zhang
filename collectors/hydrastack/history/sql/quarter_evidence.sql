-- Private read-time rollup of validated observations. Does not depend on current active state.
-- A full Pacific quarter requires a baseline and closing scan within one day of
-- each boundary and no interval above one day. Gaps are never labelled as zeros.
create view atlas_metrics.quarter_evidence as
with series as (
 select s.*,date_trunc('quarter',checked at time zone 'America/Los_Angeles') as q
 from atlas_metrics.scans s
), firsts as (
 select distinct on(s.company_id,s.source_type,o.job_id)
 s.company_id,s.source_type,o.job_id,s.q,s.prior_id,st.title
 from series s join collector_history.observations o on o.run_id=s.run_id
 join collector_history.states st on st.state_id=o.state_id
 order by s.company_id,s.source_type,o.job_id,s.checked,s.run_id
), titles as (
 select company_id,source_type,q,jsonb_agg(title order by job_id) as new_titles
 from firsts where prior_id is not null group by 1,2,3
), spans as (
 select company_id,source_type,q,min(prior_at) as baseline,max(checked) as last_check,
 count(*) as scans,max(checked-prior_at) as max_gap, sum(first_observed) as expected,
 bool_and(prior_id is not null and first_observed is not null) as linked
 from series group by 1,2,3
)
select s.company_id,s.source_type,c.name as employer,s.q::date as quarter,
 s.scans,s.last_check,
 coalesce(s.linked and s.baseline<=(s.q at time zone 'America/Los_Angeles')
 and now()>=((s.q+interval '3 months') at time zone 'America/Los_Angeles')
 and s.last_check>=((s.q+interval '3 months') at time zone 'America/Los_Angeles')-interval '24 hours'
 and s.max_gap<=interval '24 hours'
 and s.expected=coalesce(jsonb_array_length(t.new_titles),0),false) as covered,
 coalesce(t.new_titles,'[]'::jsonb) as new_titles
from spans s join public.companies c on c.id=s.company_id
left join titles t using(company_id,source_type,q);
revoke all on atlas_metrics.quarter_evidence from public,anon,authenticated;
