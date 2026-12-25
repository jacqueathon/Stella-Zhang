-- Already applied to production through Supabase migrations. Do not replay on merge.
-- atlas_auto_private_panel
create schema atlas_auto;
revoke all on schema atlas_auto from public,anon,authenticated,service_role;
create view atlas_auto.evidence with (security_invoker=true) as
with raw as (
 select employer,provider,native,title,url,reported,observed,category,0 priority
 from atlas_metrics.pro_vacancies where company_id is not null and
 (atlas_top.local_city(locations) or (locations like 'California - %' and atlas_top.local_city(substr(locations,14)||', CA'))
 or atlas_top.local_city(regexp_replace(locations,'^(United States, |Office - )','','i')))
 union all
 select p.employer,p.source,p.native,p.title,p.source_url,p.reported,p.observed,
 case when r in (0,21) then 'marketing' when r in (2,3) then 'finance'
 when r=1 then 'analytics' when r in (8,11,22) then 'technology' when r=18 then 'operations' end,1
 from atlas_top.posts p join atlas_top.targets t on p.employer=t.name
 cross join lateral (select atlas_forecast.role_id(p.title) r offset 0) a
 where (p.source='simplify' and p.native ~ '^[0-9a-f-]{36}$')
 or (p.source='professional/jobright' and p.native ~ '^[0-9a-f]{24}$')
), cleaned as (
 select *,lower(regexp_replace(split_part(split_part(url,'?',1),'#',1),'/+$','')) link,
 trim(regexp_replace(lower(title),'[^a-z0-9]+',' ','g')) norm
 from raw where category in ('marketing','analytics','technology','operations','finance')
 and reported between date '2024-01-01' and observed and observed <= (now() at time zone 'UTC')::date
 and native<>'' and employer<>'' and url ~ '^https://[^[:space:]/]+/[^[:space:]]+' and length(trim(title))>=3
 and title !~* '\m(interns?|internships?|co[ -]?op)\M'
), by_link as (
 select distinct on (employer,link) * from cleaned order by employer,link,priority,reported,provider,native
)
select distinct on (employer,reported,norm) employer,reported,category,provider,native
 from by_link where norm<>'' order by employer,reported,norm,priority,provider,native;
create table atlas_auto.panel(employer text,q date,ads int not null,breadth int not null,primary key(employer,q));
alter table atlas_auto.panel enable row level security;
create view atlas_auto.windows with (security_invoker=true) as
select a.*,case when b.n=4 then atlas_forecast.wave(a.ads,a.breadth,b.med) end outcome
from atlas_auto.panel a cross join lateral (
 select count(*) n,percentile_cont(.5) within group(order by ads)::numeric med from atlas_auto.panel x
 where x.employer=a.employer and x.q>=a.q-interval '1 year' and x.q<a.q
) b;
CREATE OR REPLACE FUNCTION atlas_auto.score(origin date)
 RETURNS TABLE(employer text, cutoff date, target date, horizon integer, outcome boolean, train_n bigint, prior numeric, estimate numeric)
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
with w as materialized (select * from atlas_auto.windows where q<origin),
features as materialized (
 select a.employer,(a.q+interval '3 months')::date cutoff,
   (a.q+make_interval(months=>3*h))::date target,h horizon,
   (a.ads>=10)::int+(a.breadth>=3)::int segment,
   y.outcome
 from w a cross join generate_series(1,5) h
 left join w y on y.employer=a.employer and y.q=a.q+make_interval(months=>3*h)
 where (select count(*) from w b where b.employer=a.employer
   and b.q between a.q-interval '9 months' and a.q)=4
)
select f.employer,f.cutoff,f.target,f.horizon,f.outcome,t.n,
  rates.base,case when t.n>0 then (t.season_wins+6*pool.p)/(t.season_n+6) end
from features f
cross join lateral (
 select count(*) n, count(*) filter(where x.outcome) wins,
 count(*) filter(where same_group) group_n, count(*) filter(where same_group and x.outcome) group_wins,
 count(*) filter(where same_group and same_season) season_n,
 count(*) filter(where same_group and same_season and x.outcome) season_wins
 from (select g.*,g.segment=f.segment same_group,
   extract(quarter from g.target)=extract(quarter from f.target) same_season
   from features g where g.horizon=f.horizon
   and g.target<f.cutoff and g.outcome is not null) x
) t
cross join lateral (select (t.wins+1.0)/(t.n+2) base) rates
cross join lateral (select (t.group_wins+10*rates.base)/(t.group_n+10) p) pool
where f.cutoff=origin
$function$
;
revoke all on all functions in schema atlas_auto from public,anon,authenticated,service_role;
revoke all on all tables in schema atlas_auto from public,anon,authenticated,service_role;


-- atlas_auto_scorecard
create table atlas_auto.issued(
 employer text references atlas_top.targets(name),origin date,target date,horizon int not null check(horizon between 2 and 5),
 issued_at timestamptz not null, probability numeric not null check(probability between 0 and 1),
 baseline numeric not null check(baseline between 0 and 1), samples bigint not null check(samples>0),
 primary key(employer,origin,target),check((issued_at at time zone 'America/Los_Angeles')::date<target),
 check(target=(origin+make_interval(months=>3*(horizon-1)))::date));
create table atlas_auto.latest(id boolean primary key default true check(id), refreshed timestamptz not null, payload jsonb not null,
 coverage jsonb not null, diagnostics jsonb not null);
create table atlas_auto.truth(employer text,q date,outcome boolean not null,primary key(employer,q));
alter table atlas_auto.truth enable row level security;
alter table atlas_auto.issued enable row level security;
alter table atlas_auto.latest enable row level security;
create view atlas_auto.outcomes with (security_invoker=true) as
select i.*,w.outcome,least(4,floor(5*i.probability)) bucket
from atlas_auto.issued i join atlas_auto.truth w on w.employer=i.employer and w.q=i.target;
create view atlas_auto.quality with (security_invoker=true) as
with bins as (
 select horizon,bucket,count(*) n,abs(avg(probability)-avg(outcome::int)) gap
 from atlas_auto.outcomes group by 1,2
), scores as (
 select horizon,count(*) tests,count(distinct employer) companies,count(distinct target) quarters,
 count(*) filter(where outcome) positives,
 avg((probability-outcome::int)^2) brier,avg((baseline-outcome::int)^2) naive
 from atlas_auto.outcomes group by 1
)
select s.*,b.ece,b.supported from scores s join (
 select horizon,sum(n*gap)/sum(n) ece,array_agg(bucket) filter(where n>=20 and gap<=.10) supported
 from bins group by 1
) b using(horizon);
revoke all on all tables in schema atlas_auto from public,anon,authenticated,service_role;

-- atlas_auto_report
create function atlas_auto.report(start_q date) returns jsonb language sql stable set search_path=pg_catalog as $$
 with graded as (
 select i.*,coalesce(q.tests>=100 and q.companies>=10 and q.quarters>=8
 and least(q.positives,q.tests-q.positives)>=15 and q.brier<q.naive and q.ece<=.05
 and least(4,floor(5*i.probability))=any(q.supported)
 and (select count(*) from atlas_auto.outcomes o where o.employer=i.employer and o.horizon=i.horizon)>=4
 and exists(select from atlas_auto.truth w where w.employer=i.employer and w.q=(start_q-interval '3 months')::date),false) passed
 from atlas_auto.issued i left join atlas_auto.quality q using(horizon)
 where origin=start_q or (target=start_q and origin=(start_q-interval '3 months')::date)
 )
 select jsonb_build_object('as_of',now(),'rows',coalesce(jsonb_agg(jsonb_build_object(
 'employer',employer,'year',extract(year from target),'quarter',extract(quarter from target),
 'probability',probability,'samples',samples,'validation',case when passed then 'prospective-v1' else 'experimental' end,
 'issued_at',issued_at) order by employer,target),'[]')) from graded
$$;
revoke all on all functions in schema atlas_auto from public,anon,authenticated,service_role;

-- atlas_auto_snapshot_flags
alter table atlas_auto.panel add column active boolean not null default true;
alter table atlas_auto.truth add column active boolean not null default true;
alter table atlas_auto.issued add column active boolean not null default true;
create or replace view atlas_auto.windows with (security_invoker=true) as
select a.employer,a.q,a.ads,a.breadth,case when b.n=4 then atlas_forecast.wave(a.ads,a.breadth,b.med) end outcome
from atlas_auto.panel a cross join lateral (
 select count(*) n,percentile_cont(.5) within group(order by ads)::numeric med from atlas_auto.panel x
 where x.active and x.employer=a.employer and x.q>=a.q-interval '1 year' and x.q<a.q
) b where a.active;
create or replace view atlas_auto.outcomes with (security_invoker=true) as
select i.employer,i.origin,i.target,i.horizon,i.issued_at,i.probability,i.baseline,i.samples,w.outcome,least(4,floor(5*i.probability)) bucket
from atlas_auto.issued i join atlas_auto.truth w on w.employer=i.employer and w.q=i.target where i.active and w.active;
CREATE OR REPLACE FUNCTION atlas_auto.report(start_q date)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
 with graded as (
 select i.*,coalesce(q.tests>=100 and q.companies>=10 and q.quarters>=8
 and least(q.positives,q.tests-q.positives)>=15 and q.brier<q.naive and q.ece<=.05
 and least(4,floor(5*i.probability))=any(q.supported)
 and (select count(*) from atlas_auto.outcomes o where o.employer=i.employer and o.horizon=i.horizon)>=4
 and exists(select from atlas_auto.truth w where w.active and w.employer=i.employer and w.q=(start_q-interval '3 months')::date),false) passed
 from atlas_auto.issued i left join atlas_auto.quality q using(horizon)
 where i.active and (origin=start_q or (target=start_q and origin=(start_q-interval '3 months')::date))
 )
 select jsonb_build_object('as_of',now(),'rows',coalesce(jsonb_agg(jsonb_build_object(
 'employer',employer,'year',extract(year from target),'quarter',extract(quarter from target),
 'probability',probability,'samples',samples,'validation',case when passed then 'prospective-v1' else 'experimental' end,
 'issued_at',issued_at) order by employer,target),'[]')) from graded
$function$
;

-- atlas_auto_stage
create function atlas_auto.stage(start_q date) returns void language plpgsql set search_path=pg_catalog as $$
begin
 update atlas_auto.panel set active=false where active;
 insert into atlas_auto.panel(employer,q,ads,breadth)
 select employer,q,sum(n),count(*) filter(where n>=2) from (
 select employer,date_trunc('quarter',reported::timestamp)::date q,category,count(*) n
 from atlas_auto.evidence where reported<start_q group by 1,2,3
 ) a group by 1,2 on conflict(employer,q) do update set active=true,ads=excluded.ads,breadth=excluded.breadth;
 if not exists(select from atlas_auto.panel where active) then raise exception 'Missing history';end if;
 update atlas_auto.truth set active=false where active;
 insert into atlas_auto.truth(employer,q,outcome)
 select employer,q,bool_and(outcome) from atlas_forecast.windows
 where cohort='covered' and q<start_q group by 1,2 having count(*)=1 and count(outcome)=1
 on conflict(employer,q) do update set active=true,outcome=excluded.outcome;
 update atlas_auto.issued set active=false where origin=start_q and active;
 insert into atlas_auto.issued(employer,origin,target,horizon,issued_at,probability,baseline,samples)
 select s.employer,start_q,target,horizon,now(),round(estimate,5),prior,train_n
 from atlas_auto.score(start_q) s join atlas_top.targets t on s.employer=t.name
 where target>start_q and train_n>0 and estimate between 0 and 1
 on conflict(employer,origin,target) do update set active=true,issued_at=excluded.issued_at,probability=excluded.probability,baseline=excluded.baseline,samples=excluded.samples;
end $$;
revoke all on all functions in schema atlas_auto from public,anon,authenticated,service_role;

-- atlas_auto_daily_model
create function atlas_auto.refresh() returns int language plpgsql set jit=off set search_path=pg_catalog as $$
declare
 start_q date:=date_trunc('quarter',now() at time zone 'America/Los_Angeles')::date;
 report jsonb; stats jsonb; health jsonb;
begin
 if not pg_try_advisory_xact_lock(hashtext('atlas_auto_daily_v1')) then return 0; end if;
 if (select count(*) from atlas_top.targets)<>28 then raise exception 'Unexpected target count';end if;
 perform atlas_auto.stage(start_q);
 select coalesce(jsonb_agg(q order by horizon),'[]') into health from atlas_auto.quality q;
 select jsonb_object_agg(name,n) into stats from (
 select t.name,count(p.q) n from atlas_top.targets t left join atlas_auto.panel p on p.employer=t.name
 and p.active and p.q>=start_q-interval '1 year' and p.q<start_q group by 1
 ) r;
 report:=atlas_auto.report(start_q);
 insert into atlas_auto.latest values(true,now(),report,stats,health)
 on conflict(id) do update set refreshed=excluded.refreshed,payload=excluded.payload,coverage=excluded.coverage,diagnostics=excluded.diagnostics;
 return jsonb_array_length(report->'rows');
end $$;
revoke all on all functions in schema atlas_auto from public,anon,authenticated,service_role;

-- atlas_auto_publish
create or replace function public.atlas_top_outlook_v1() returns jsonb language sql stable security definer set search_path='' as $$
 select payload from atlas_auto.latest where refreshed between now()-interval '72 hours' and now()
$$;
revoke all on function public.atlas_top_outlook_v1() from public,anon,authenticated,service_role;
grant execute on function public.atlas_top_outlook_v1() to authenticated;
select cron.schedule('atlas-auto-daily-v1','46 18 * * *',$cron$set statement_timeout='45s'; select atlas_auto.refresh();$cron$);
