-- Private research only. No public RPC, publication, queue writes or model calls.
create schema atlas_forecast;
revoke all on schema atlas_forecast from public,anon,authenticated,service_role;

-- Role order mirrors dist/role-outlook.mjs. Unknowns count towards volume only.
create function atlas_forecast.role_id(title text) returns int
language sql immutable strict set search_path=pg_catalog as $$
  select case
    when s ~* '\m(product marketing|marketing communications|brand marketing)\M' then 0
    when s ~* '\m(financial|finance|investment|credit) analyst\M' then 2
    when s ~* '\m(data|analytics) (analyst|scientist|engineer)\M' then 1
    when s ~* '\m(product manager|product management|product owner|product lead)\M' then 19
    when s ~* '\m(cyber\w*|information security|security engineer|infosec)\M' then 8
    when s ~* '\m(data|analytics|business intelligence|business analyst|statistics|machine learning|insights|bi analyst)\M' then 1
    when regexp_replace(s,'\mit\M','','gi') ~* '\m(software|developer|programmer|devops|cloud|information technology|it|network engineer|systems administrator|full[ -]stack|embedded linux)\M' then 22
    when s ~* '\m(human resources|hr|recruit\w*|talent|people operations|benefits|hrbp)\M' then 15
    when s ~* '\m(consult\w*|strategy|strategic planning)\M' then 7
    when s ~* '\m(marketing|copywrit\w*|communications?|social media|public relations|brand|growth marketing|content strateg\w*|seo|sem|growth|advertising)\M' and s !~* '\m(engineer\w*|hardware|software|rf|satellite|network|manufacturing|secure|sourcing|buyer|systems|technician|radios?|electrical|industrial|supply chain|test|avionics|quality)\M' then 0
    when s ~* '\m(accounting|accountant|audit\w*|tax|bookkeep\w*|controller|payroll)\M' then 3
    when s ~* '\m(financ\w*|fp&a|investment|banking|treasury|credit|equity|portfolio|underwriting)\M' then 2
    when s ~* '\m(sales|partnership\w*|business development|account executive|customer success)\M' then 21
    when s ~* '\m(architectural|architecture|construction|civil engineer|estimator)\M' then 4
    when s ~* '\m(design\w*|user experience|ux|ui)\M' then 9
    when s ~* '\m(healthcare|clinical|nurse|nursing|medical|physician|patient)\M' then 14
    when s ~* '\m(government|public policy|public affairs|policy analyst)\M' then 13
    when s ~* '\m(environment\w*|sustainability|climate|ecology)\M' then 12
    when s ~* '\m(media|film|animation|entertainment|producer|video|editor)\M' then 5
    when s ~* '\m(biology|biotech\w*|life science\w*|biologist|biomedical|pharma\w*|laboratory)\M' then 6
    when s ~* '\m(education|teach\w*|tutor|instructor)\M' then 10
    when s ~* '\m(law|legal|compliance|attorney|counsel|paralegal)\M' then 16
    when s ~* '\m(nonprofit|social work\w*|social services|community engagement)\M' then 17
    when s ~* '\m(operations|supply chain|procurement|logistics|warehouse|buyer|inventory|sourcing)\M' then 18
    when s ~* '\m(research\w*|academ\w*|professor|scientist)\M' then 20
    when s ~* '\m(electrician|weld\w*|technician|plumber|machinist|mechanic|carpenter)\M' then 23
    when s ~* '\m(engineer\w*|manufactur\w*|mechanical|electrical|avionics|hardware|industrial)\M' then 11
    else -1 end from (select regexp_replace(title,'[-‐–]',' ','g') s) t
$$;

create table atlas_forecast.panel (
  cohort text check(cohort in ('reconstructed','timely_sample','covered')),
  company_id uuid, employer text not null, q date, ads int not null check(ads>=0),
  breadth int not null check(breadth>=0), primary key(cohort,company_id,q)
);
create table atlas_forecast.runs (
  ran_at timestamptz primary key default clock_timestamp(), origin date not null,
  evidence_rows int not null, performance jsonb not null, predictions jsonb not null
);
alter table atlas_forecast.panel enable row level security;
alter table atlas_forecast.runs enable row level security;
create function atlas_forecast.wave(n int, breadth int, baseline numeric)
returns boolean immutable strict language sql set search_path=pg_catalog as $$
 select n>=10 and breadth>=3 and n>=1.25*baseline
$$;

-- Use an exact calendar window. Missing quarters are never imputed as zero.
create view atlas_forecast.windows with (security_invoker=true) as
select a.cohort,a.company_id,a.employer,a.q,a.ads,a.breadth,
  b.med,b.n=4 as complete_history,
  case when b.n=4 then atlas_forecast.wave(a.ads,a.breadth,b.med) end as outcome
from atlas_forecast.panel a cross join lateral (
 select count(*) n,percentile_cont(0.5) within group(order by x.ads)::numeric med
 from atlas_forecast.panel x where x.cohort=a.cohort and x.company_id=a.company_id
 and x.q>=a.q-interval '12 months' and x.q<a.q
) b;

-- Direct forecasts for one through five quarters from the last closed quarter.
-- Each fit sees only outcomes available at its origin. Smooth sparse cells
-- towards the historical rate, then towards comparable employer quarters.
create function atlas_forecast.score(origin date) returns table(
 cohort text,company_id uuid,employer text,cutoff date,target date,horizon int,
 outcome boolean,train_n bigint,prior numeric,estimate numeric)
language sql stable set search_path=pg_catalog as $$
with w as materialized (select * from atlas_forecast.windows where q<origin),
features as materialized (
 select a.cohort,a.company_id,a.employer,(a.q+interval '3 months')::date cutoff,
   (a.q+make_interval(months=>3*h))::date target,h horizon,
   (a.ads>=10)::int+(a.breadth>=3)::int segment,
   y.outcome
 from w a cross join generate_series(1,5) h
 left join w y on y.cohort=a.cohort and y.company_id=a.company_id and y.q=a.q+make_interval(months=>3*h)
 where (select count(*) from w b where b.company_id=a.company_id and b.cohort=a.cohort
   and b.q between a.q-interval '9 months' and a.q)=4
)
select f.cohort,f.company_id,f.employer,f.cutoff,f.target,f.horizon,f.outcome,t.n,
  rates.base,case when t.n>0 then (t.season_wins+6*pool.p)/(t.season_n+6) end
from features f
cross join lateral (
 select count(*) n, count(*) filter(where x.outcome) wins,
 count(*) filter(where same_group) group_n, count(*) filter(where same_group and x.outcome) group_wins,
 count(*) filter(where same_group and same_season) season_n,
 count(*) filter(where same_group and same_season and x.outcome) season_wins
 from (select g.*,g.segment=f.segment same_group,
   extract(quarter from g.target)=extract(quarter from f.target) same_season
   from features g where g.cohort=f.cohort and g.horizon=f.horizon
   and g.target<f.cutoff and g.outcome is not null) x
) t
cross join lateral (select (t.wins+1.0)/(t.n+2) base) rates
cross join lateral (select (t.group_wins+10*rates.base)/(t.group_n+10) p) pool
where f.outcome is not null or f.cutoff=origin
$$;

create function atlas_forecast.refresh() returns int language plpgsql set search_path=pg_catalog as $$
declare start_q date:=date_trunc('quarter',now() at time zone 'America/Los_Angeles')::date;
  total int;
begin
 if not pg_try_advisory_xact_lock(hashtext('atlas_forecast_v1')) then return 0; end if;
 -- Rebuild only derived features. The raw evidence and prior runs are retained.
 delete from atlas_forecast.panel;
 insert into atlas_forecast.panel
 with samples as (
  select v.company_id,v.employer,date_trunc('quarter',v.reported)::date q,v.category,
   v.provider,v.native,v.observed
  from atlas_metrics.pro_vacancies v where v.reported<start_q and v.category is not null
    and v.company_id is not null and v.reported<=v.observed
 ), groups as (
   select cohort,company_id,max(employer) employer,q,category,count(distinct (provider,native)) n
   from samples cross join (values ('reconstructed'),('timely_sample')) m(cohort)
   where cohort='reconstructed' or observed<q+interval '3 months'
   group by cohort,company_id,q,category
 ) select cohort,company_id,max(employer),q,sum(n),count(*) filter(where n>=2)
 from groups group by cohort,company_id,q;
 -- Omit ambiguous multiple-board quarters rather than double-counting.
 insert into atlas_forecast.panel
 with eligible as (
   select *,count(*) over(partition by company_id,quarter) sources
   from atlas_metrics.quarter_evidence where quarter<start_q
 ) select 'covered',company_id,employer,quarter,jsonb_array_length(new_titles),
  (select count(*) from (
    select atlas_forecast.role_id(t) role from jsonb_array_elements_text(new_titles) t
    group by 1 having count(*)>=2
  ) r where role>=0)
 from eligible where covered and sources=1;
 select count(*) into total from atlas_forecast.panel;
 with s as materialized (select * from atlas_forecast.score(start_q)),
 metrics as (
   select cohort,horizon,count(*) tests,count(distinct company_id) employers,
    count(distinct target) quarters,count(*) filter(where outcome) waves,
    round(avg((estimate-outcome::int)^2),5) brier,
    round(avg((prior-outcome::int)^2),5) baseline_brier,
    round(avg(estimate),4) mean_estimate,round(avg(outcome::int),4) frequency
   from s where outcome is not null and estimate is not null group by cohort,horizon
 ), bins as (
   select cohort,horizon,least(4,floor(estimate*5)::integer) bucket,
     count(*) tests,round(avg(estimate),4) mean_estimate,round(avg(outcome::int),4) frequency
   from s where outcome is not null and estimate is not null group by 1,2,3
 ), diagnostics as (
   select m.*,(select jsonb_agg(b order by b.bucket) from bins b
     where b.cohort=m.cohort and b.horizon=m.horizon) calibration
   from metrics m
 ), future as (
   select cohort,company_id,employer,target,horizon,train_n,round(estimate,5) estimate,
          false reviewed,false calibrated
   from s where cutoff=start_q and estimate is not null
 )
 insert into atlas_forecast.runs(origin,evidence_rows,performance,predictions)
 select start_q,total,coalesce((select jsonb_agg(m order by cohort,horizon) from diagnostics m),'[]'),
 coalesce((select jsonb_agg(f order by cohort,employer,target) from future f),'[]');
 return total;
end $$;
revoke all on all tables in schema atlas_forecast from public,anon,authenticated,service_role;
revoke execute on all functions in schema atlas_forecast from public,anon,authenticated,service_role;
select cron.schedule('atlas-forecast-private-v1','37 16 * * *','select atlas_forecast.refresh()');
