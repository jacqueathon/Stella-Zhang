create or replace view atlas_metrics.professional_coverage with (security_invoker=true) as
select c.company_id,c.employer,c.q,c.reports,c.surviving,p.observed_roles,p.functions
from atlas_metrics.discovery_coverage c left join (
 select company_id,date_trunc('quarter',(case when v.provider in ('jobright','linkedin_archive') then v.reported else s.observed end)::timestamp)::date q,
 count(distinct (v.provider,v.native)) observed_roles,count(distinct category) functions
 from atlas_metrics.pro_vacancies v join atlas_metrics.pro_sightings s using(provider,native) group by 1,2
) p using(company_id,q);
