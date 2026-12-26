-- Retrospective comparisons only. No writes, triggers, cache or forecast dependencies.
create view hs_market.indicator_series as
with m as materialized (select * from hs_market.latest),
-- One original USD concept per issuer and quarter. Never sum comparative filings.
disclosures as (
 select distinct on (entity,date_trunc('quarter',period::timestamp),item.key)
   entity,date_trunc('quarter',period::timestamp)::date q,item.key concept,
   item.value::numeric amount, facts->>'cik' identity_key, observed_at
 from m cross join lateral jsonb_each_text(facts->'usd') item
 where provider='sec' and facts->>'duration'='quarter'
   and item.key in ('RevenueFromContractWithCustomerExcludingAssessedTax','Revenues',
                    'SalesRevenueNet','ResearchAndDevelopmentExpense')
 order by entity,date_trunc('quarter',period::timestamp),item.key,
          (facts->>'filed')::date,dimension
), financial as (
 select distinct on (entity,q,metric) entity,q,metric,amount,identity_key||'/'||concept as scope,observed_at
 from (select *,case when concept='ResearchAndDevelopmentExpense' then 'research' else 'revenue' end metric
       from disclosures) d
 order by entity,q,metric,case concept when 'RevenueFromContractWithCustomerExcludingAssessedTax'
     then 1 when 'Revenues' then 2 else 3 end
), parts as (
 select entity,period q,dimension,metric,amount,observed_at
 from m cross join lateral (values
   ('contracts',case when provider='contracts' then (facts->>'net_cents')::numeric/100 end),
   ('payroll',case when provider='qcew' then (facts->>'jobs_end')::numeric end),
   ('hires',case when provider='qwi' then (facts->>'hires')::numeric end),
   ('separations',case when provider='qwi' then (facts->>'separations')::numeric end)
 ) v(metric,amount) where amount is not null
)
select * from financial
union all
select entity,q,metric,sum(amount),string_agg(dimension,',' order by dimension),max(observed_at)
from parts group by entity,q,metric having metric='contracts' or count(distinct dimension)=12;
revoke all on hs_market.indicator_series from public,anon,authenticated,service_role;

create view hs_market.posting_totals as
with ads as (
 select employer, date_trunc('quarter',reported::timestamp)::date q,
 case
  when location ~* '^(Irvine|Costa Mesa|Santa Ana|Huntington Beach|Anaheim|Newport Beach|Tustin|Orange|Fullerton|Brea|Aliso Viejo|Lake Forest|Cypress|Fountain Valley), (CA|California)(, United States)?$' then '06059'
  when location ~* '^(Los Angeles|Long Beach|Hawthorne|El Segundo|Torrance|Santa Monica|Pasadena|Culver City|Burbank|Glendale|Carson|Inglewood|Redondo Beach|Manhattan Beach), (CA|California)(, United States)?$' then '06037'
 end county
 from hs_vault.distinct_ads where reported>=date '2022-01-01'
)
select k.entity,q,count(*) as ads from ads cross join lateral (values(employer),(county)) k(entity)
where k.entity is not null group by k.entity,q;
revoke all on hs_market.posting_totals from public,anon,authenticated,service_role;

create function public.hs_indicator_study_v1() returns jsonb language plpgsql stable
security definer set search_path='' set jit=off as $$
declare cutoff date:=date_trunc('quarter',now() at time zone 'America/Los_Angeles')::date;
begin
 if not exists(select from hs_ops_monitor.readers where user_id=auth.uid()) then
   raise exception 'Restricted' using errcode='42501';
 end if;
 return (
 with signals as materialized (select * from hs_market.indicator_series where q<cutoff),
 ads as materialized (select * from hs_market.posting_totals where q<cutoff)
 select jsonb_build_object('cutoff',cutoff,
   'signals',(select jsonb_agg(jsonb_build_array(entity,metric,q,amount,scope,observed_at)
                 order by entity,metric,q) from signals),
   'ads',(select jsonb_agg(jsonb_build_array(entity,q,ads.ads)) from ads
          where entity in (select entity from signals)))
 );
end $$;
revoke all on function public.hs_indicator_study_v1() from public,anon,authenticated,service_role;
grant execute on function public.hs_indicator_study_v1() to authenticated;
