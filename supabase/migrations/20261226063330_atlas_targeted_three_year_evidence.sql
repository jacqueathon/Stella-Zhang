set local lock_timeout='1s';
create table atlas_top.backfill_2024_26(employer text primary key references atlas_top.targets(name));
alter table atlas_top.backfill_2024_26 enable row level security;
revoke all on atlas_top.backfill_2024_26 from public,anon,authenticated,service_role;
insert into atlas_top.backfill_2024_26 values ('AbbVie / Allergan Aesthetics'),
('AEG Worldwide'),
('Capital Group'),
('Edwards Lifesciences'),
('Experian'),
('Fanatics Collectibles'),
('Hyundai Motor America'),
('Ingram Micro'),
('ITT Cannon'),
('Naughty Dog'),
('Pacific Life'),
('PIMCO'),
('PlayStation Global'),
('Red Bull'),
('Reddit'),
('Rivian'),
('Roku'),
('Taco Bell'),
('TCL North America'),
('The Trade Desk'),
('Veeva Systems'),
('ZipRecruiter');
create table atlas_top.verified_regional(
 employer text references atlas_top.backfill_2024_26, native text, ats_id text not null, reported date not null,
 observed date not null, source_url text not null,title text not null, primary key(employer,native),
 check(reported between date '2024-01-01' and date '2026-12-31' and reported<=observed)
);
alter table atlas_top.verified_regional enable row level security;
revoke all on atlas_top.verified_regional from public,anon,authenticated,service_role;
insert into atlas_top.verified_regional
select p.employer,p.native,'greenhouse:'||b.board_token||':'||b.external_id,
 (b.event_at at time zone 'America/Los_Angeles')::date,p.observed,p.source_url,p.title
from atlas_top.posts p join atlas_top.backfill_2024_26 t using(employer)
join atlas_metrics.board_evidence b on p.native=b.job_id::text
join public.companies c on c.id=b.company_id and c.name=p.employer
where p.source='regional' and p.reported is null and b.applied and b.provider='greenhouse' and b.field='first_published'
 and p.source_url=split_part(b.source_url,'?',1) and p.title=left(b.title,300)
 and (b.event_at at time zone 'America/Los_Angeles')::date between date '2024-01-01' and least(date '2026-12-31',p.observed);
update atlas_top.posts p set reported=b.reported from atlas_top.verified_regional b
 where p.employer=b.employer and p.native=b.native and p.source='regional' and p.reported is null;
insert into atlas_top.posts(employer,source,native,reported,observed,title,source_url)
select a.employer,'simplify',a.archive_id,a.reported_date,a.snapshot_date,left(a.title,300),split_part(a.source_url,'?',1)
from atlas_metrics.archive_ads a join atlas_top.backfill_2024_26 t using(employer)
where a.reported_date between date '2024-01-01' and least(a.snapshot_date,date '2026-12-31')
 and a.snapshot_date is not null and a.repository in ('Summer2026-Internships','New-Grad-Positions')
 and a.archive_id ~ '^[a-f0-9-]{36}$' and a.source_url ~ '^https://[^[:space:]]+$'
 and exists(select from regexp_split_to_table(a.locations,';') l where atlas_top.local_city(trim(l)))
on conflict do nothing;
create or replace view atlas_auto.evidence with (security_invoker=true) as
 WITH raw AS (
         SELECT pro_vacancies.employer,
            pro_vacancies.provider,
            pro_vacancies.native,
            pro_vacancies.title,
            pro_vacancies.url,
            pro_vacancies.reported,
            pro_vacancies.observed,
            pro_vacancies.category,
            0 AS priority
           FROM atlas_metrics.pro_vacancies
          WHERE pro_vacancies.company_id IS NOT NULL AND (atlas_top.local_city(pro_vacancies.locations) OR pro_vacancies.locations ~~ 'California - %'::text AND atlas_top.local_city(substr(pro_vacancies.locations, 14) || ', CA'::text) OR atlas_top.local_city(regexp_replace(pro_vacancies.locations, '^(United States, |Office - )'::text, ''::text, 'i'::text)))
        UNION ALL
         SELECT p.employer,
            p.source,
            p.native,
            p.title,
            p.source_url,
            p.reported,
            p.observed,
                CASE
                    WHEN a.r = ANY (ARRAY[0, 21]) THEN 'marketing'::text
                    WHEN a.r = ANY (ARRAY[2, 3]) THEN 'finance'::text
                    WHEN a.r = 1 THEN 'analytics'::text
                    WHEN a.r = ANY (ARRAY[8, 11, 22]) THEN 'technology'::text
                    WHEN a.r = 18 THEN 'operations'::text
                    ELSE NULL::text
                END AS "case",
            1
           FROM atlas_top.posts p
             JOIN atlas_top.targets t ON p.employer = t.name
             CROSS JOIN LATERAL ( SELECT atlas_forecast.role_id(p.title) AS r
                 OFFSET 0) a
          WHERE p.source = 'simplify'::text AND p.native ~ '^[0-9a-f-]{36}$'::text OR p.source = 'professional/jobright'::text AND p.native ~ '^[0-9a-f]{24}$'::text
          OR (p.source='regional' and p.reported is not null and p.title !~* '\m(general counsel|attorney)\M' and exists (
           select from atlas_top.verified_regional b where b.employer=p.employer and b.native=p.native
           and b.reported=p.reported and b.source_url=p.source_url and b.title=p.title
           and not exists (select from atlas_metrics.pro_vacancies v where v.employer=b.employer
             and v.provider='greenhouse' and v.native=b.ats_id and v.company_id is not null)))
        ), cleaned AS (
         SELECT raw.employer,
            raw.provider,
            raw.native,
            raw.title,
            raw.url,
            raw.reported,
            raw.observed,
            raw.category,
            raw.priority,
            lower(regexp_replace(split_part(split_part(raw.url, '?'::text, 1), '#'::text, 1), '/+$'::text, ''::text)) AS link,
            TRIM(BOTH FROM regexp_replace(lower(raw.title), '[^a-z0-9]+'::text, ' '::text, 'g'::text)) AS norm
           FROM raw
          WHERE (raw.category = ANY (ARRAY['marketing'::text, 'analytics'::text, 'technology'::text, 'operations'::text, 'finance'::text])) AND raw.reported >= '2024-01-01'::date AND raw.reported <= raw.observed AND raw.observed <= (now() AT TIME ZONE 'UTC'::text)::date AND raw.native <> ''::text AND raw.employer <> ''::text AND raw.url ~ '^https://[^[:space:]/]+/[^[:space:]]+'::text AND length(TRIM(BOTH FROM raw.title)) >= 3 AND raw.title !~* '\m(interns?|internships?|co[ -]?op)\M'::text
        ), by_link AS (
         SELECT DISTINCT ON (cleaned.employer, cleaned.link) cleaned.employer,
            cleaned.provider,
            cleaned.native,
            cleaned.title,
            cleaned.url,
            cleaned.reported,
            cleaned.observed,
            cleaned.category,
            cleaned.priority,
            cleaned.link,
            cleaned.norm
           FROM cleaned
          ORDER BY cleaned.employer, cleaned.link, cleaned.priority, cleaned.reported, cleaned.provider, cleaned.native
        )
 SELECT DISTINCT ON (employer, reported, norm) employer,
    reported,
    category,
    provider,
    native
   FROM by_link
  WHERE norm <> ''::text
  ORDER BY employer, reported, norm, priority, provider, native;

CREATE OR REPLACE FUNCTION public.hs_forecast_console()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET jit TO 'off'
AS $function$
declare
 anchor date:=date_trunc('quarter',now() at time zone 'America/Los_Angeles')::date;
begin
 if not exists(select from hs_ops_monitor.readers where user_id=auth.uid()) then
   raise exception 'Restricted' using errcode='42501';
 end if;
 return (
 with evidence as materialized (
  select e.employer,e.provider,e.reported,e.category,date_trunc('quarter',e.reported::timestamp)::date q
  from atlas_auto.evidence e join atlas_top.targets t on t.name=e.employer
 ), by_q as (
  select employer,q,sum(n) ads,count(*) filter(where n>=2) breadth from
  (select employer,q,category,count(*) n from evidence where q<anchor group by 1,2,3) z group by 1,2
 ), spans as (
  select t.name,g.q,b.ads,p.ads staged,
    (b.ads is distinct from p.ads or b.breadth is distinct from p.breadth) as changed
  from atlas_top.targets t cross join lateral
   (select (anchor-make_interval(months=>3*i))::date q from generate_series(1,4) i) g
  left join by_q b on b.employer=t.name and b.q=g.q
  left join atlas_auto.panel p on p.employer=t.name and p.q=g.q and p.active
 ), companies as (
  select c.*,
   (select jsonb_agg(jsonb_build_object('q',m.q,'ads',m.n) order by m.q)
    from (select q,count(*) n from evidence where employer=c.name
     and q>=make_date(extract(year from anchor)::int-2,1,1) and q<=anchor group by q) m) history,
   (select jsonb_agg(jsonb_build_object('q',s.q,'ads',s.ads,'staged',s.staged,'changed',s.changed) order by s.q)
     from spans s where s.name=c.name) periods,
   (select coalesce(jsonb_object_agg(provider,n),'{}') from
    (select provider,count(*) n from evidence where employer=c.name group by 1) a) sources,
   (select coalesce(jsonb_object_agg(source,n),'{}') from
    (select source,count(*) n from atlas_top.posts where employer=c.name group by 1) a) archives,
   (select max(reported) from evidence where employer=c.name) last_eligible
  from atlas_top.coverage c
 ), schedules as materialized (
  select s.step,j.jobid,j.active,j.schedule,
    (select status from cron.job_run_details where jobid=j.jobid order by start_time desc limit 1) last_status
  from (values ('index','atlas-top-index-v1'),('fetch','atlas-top-fetch-v1'),
     ('parse','atlas-top-parse-v1'),('forecast','atlas-auto-daily-v1')) s(step,jobname)
  left join cron.job j using(jobname)
 ), events as (
  select r.start_time started,s.step,r.status,'Scheduled' as origin,
    case when r.status='failed' then case
      when r.return_message ilike '%timeout%' then 'Time limit reached'
      when r.return_message ilike '%Missing history%' then 'No eligible historical evidence'
      when r.return_message ilike '%target count%' then 'Employer registry size changed'
      else 'Review this run in Supabase Cron' end
    else null end detail
  from schedules s join cron.job_run_details r using(jobid)
  union all select started,step,status,'Manual',detail from hs_ops_monitor.forecast_actions
  union all select requested,'fetch','failed',provider,state from atlas_top.files
    where state not in ('pending','done','waiting') and requested is not null
 ), files as (
  select provider,state,count(*) n,max(requested) requested,
   count(*) filter(where attempts>=3 and state not in ('waiting','done')) exhausted,
   count(*) filter(where state not in ('done','waiting') and attempts<3 and
     (requested is null or requested<now()-interval '1 day')) eligible
  from atlas_top.files group by 1,2
 )
 select jsonb_build_object(
 'checked',now(),'anchor',anchor,'operator',exists(select from hs_ops_monitor.forecast_operators where user_id=auth.uid()),
 'companies',(select jsonb_agg(companies order by name) from companies),
 'files',coalesce((select jsonb_agg(files order by provider,state) from files),'[]'),
 'storage_blocked',pg_database_size(current_database())>360000000,
 'cooldown',(select max(requested)+interval '24 hours' from atlas_top.files where state in ('http-403','http-429') and requested>now()-interval '24 hours'),
 'schedules',(select jsonb_agg(schedules) from schedules),
 'events',coalesce((select jsonb_agg(e order by started desc) from (select * from events order by started desc limit 30) e),'[]'),
 'refreshed',(select refreshed from atlas_auto.latest where id),
 'outlook',public.atlas_top_outlook_v1())
 );
end $function$
;
