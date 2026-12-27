-- Operator only. Install as one transaction. No writes outside this new schema.
set local lock_timeout='1500ms';
set local statement_timeout='25s';
create schema z2_v95;
revoke all on schema z2_v95 from public,anon,authenticated,service_role;
create view z2_v95.roster with (security_invoker=true) as
 select company_id,employer, (now() at time zone 'America/Los_Angeles')::date as today
 from z2_evidence.packs where captured='2026-12-27 02:19:36.612285+00';

-- Current postings, not a copy of the worker queue. Stable id and content revision required.
create view z2_v95.jobs with (security_invoker=true) as
 select r.company_id,r.employer,l.id job_id,l.title,l.location,l.url,l.observed,
 j.first_seen_at,j.description_hash,md5(j.description) revision,j.description
 from z2_v95.roster r join public.jobs j using(company_id)
 join career_feed.listings l on l.id=j.id and l.employer=r.employer
 where j.is_active and l.observed<=now() and l.url like 'https://%'
 and exists(select from public.job_source_records s where s.job_id=j.id and s.permission_status='verified');

create function z2_v95.department(t text) returns text language sql immutable parallel safe
 set search_path=pg_catalog as $$
 select case
 when t ~* 'recruit|talent acquisition|human resources' then 'people'
 when t ~* 'marketing|campaign|brand manager|public relations' then 'marketing'
 when t ~* 'sales|account executive|business development' then 'sales'
 when t ~* 'merchandis|warehouse|operations|logistics|supply chain' then 'operations'
 when t ~* 'finance|accountant|accounting|financial|controller' then 'finance'
 when t ~* 'legal|counsel|paralegal' then 'legal'
 when t ~* 'data scientist|analytics|data analyst' then 'analytics'
 when t ~* 'engineer|developer' then 'engineering'
 when t ~* 'product manager|product management' then 'product'
 when t ~* 'designer|design lead' then 'design'
 when t ~* 'customer success|customer support' then 'support'
 else 'unknown' end $$;

-- Daily distinct observed vacancies by inferred function. Never convert missing days to zeros.
create view z2_v95.daily with (security_invoker=true) as
 with seen as materialized (
 select distinct j.company_id,s.job_id,(s.observed_at at time zone 'America/Los_Angeles')::date as day,
 first_value(s.title) over(partition by s.job_id,(s.observed_at at time zone 'America/Los_Angeles')::date
 order by s.observed_at desc,s.id) title
 from public.job_snapshots s join public.jobs j on j.id=s.job_id join z2_v95.roster r using(company_id)
 where s.is_active and s.observed_at>=((r.today-90)::timestamp at time zone 'America/Los_Angeles')
 and s.observed_at<(r.today::timestamp at time zone 'America/Los_Angeles'))
 select company_id,day,z2_v95.department(title) inferred_function,count(*) ads
 from seen group by 1,2,3;

-- Same-id reactivation only. Distinct matching titles can be simultaneous seats.
create view z2_v95.recurrence with (security_invoker=true) as
 with history as (
 select j.company_id,s.job_id,s.observed_at,s.is_active,
 lag(s.is_active) over(partition by s.job_id order by s.observed_at,s.id) prior
 from public.job_snapshots s join public.jobs j on s.job_id=j.id join z2_v95.roster r using(company_id)
 where s.observed_at between now()-interval '90 days' and now())
 select company_id,job_id,min(observed_at) first_sample,max(observed_at) last_sample,
 count(*) samples,count(*) filter(where is_active and prior=false) reactivations,
 max(observed_at) filter(where is_active and prior=false) latest_return
 from history group by 1,2;

create view z2_v95.possible_reposts with (security_invoker=true) as
 select b.company_id,b.job_id,a.id earlier_job,a.inactive_since,b.first_seen_at
 from z2_v95.jobs b join public.jobs a on a.company_id=b.company_id and a.id<>b.job_id
 and lower(trim(a.title))=lower(trim(b.title)) and lower(trim(a.location))=lower(trim(b.location))
 and md5(a.description)=b.revision and length(a.description)>150
 where not a.is_active and a.inactive_since<b.first_seen_at
 and b.first_seen_at-a.inactive_since<=interval '90 days';

-- Explicit pairs only, comparison of observed ads on shared days, not market share.
create view z2_v95.comparisons with (security_invoker=true) as
 with pairs(a,b,reason) as (values
 ('OpenX','The Trade Desk','programmatic advertising ecosystem'),
 ('Viant Technology','The Trade Desk','advertising buying platforms'),
 ('Viant Technology','MediaAlpha','digital advertising'),
 ('Red Bull','Liquid I.V.','functional beverages'),
 ('Rocket Lab','SpaceX','launch services'),
 ('Rocket Lab','Relativity Space','launch services'),
 ('Relativity Space','SpaceX','launch services'),
 ('Anduril Industries','Mach Industries','defence technology'),
 ('Anduril Industries','CHAOS Industries','defence technology'),
 ('Aprio','Holthouse (HCVT)','accountancy services'),
 ('SingerLewak','Aprio','accountancy services'),
 ('Buck Mason','Reformation','apparel retail') ),
 totals as materialized (select company_id,day,sum(ads) ads from z2_v95.daily group by 1,2)
 select l.company_id,h.employer peer,g.reason,x.day,x.ads own_ads,y.ads peer_ads
 from (select * from pairs union all select b,a,reason from pairs) g
 join z2_v95.roster l on l.employer=g.a join z2_v95.roster h on h.employer=g.b
 join totals x on x.company_id=l.company_id join totals y on y.company_id=h.company_id and y.day=x.day
 where g.reason<>'';

-- Candidate headlines are discovery only. Never include in the story payload.
create view z2_v95.leads with (security_invoker=true) as
 select distinct r.company_id,k.input,v.published_at,v.title,d.canonical_url
 from z2_v95.roster r join atlas_intel.candidates c using(company_id)
 join atlas_intel.document_versions v on v.id=c.version_id
 join atlas_intel.documents d on d.id=v.document_id
 cross join (values
 ('earnings','earnings call|transcript|prepared remarks'),
 ('product','launches|launch of|unveils|introduces|rolls out|new product'),
 ('restructuring','layoff|lays off|job cuts|restructur|workforce reduction|WARN notice'),
 ('leadership','appoints|names new|named chief|joins as|new CEO|new CFO|hires new'),
 ('local_expansion','opens|new office|new facility|breaks ground|lease|expands|new headquarters')
 ) k(input,pattern)
 where v.published_at between now()-interval '180 days' and now()
 and v.title ~* k.pattern and d.canonical_url like 'https://%'
 and position(lower(r.employer) in lower(v.title))>0
 and (k.input<>'local_expansion' or v.title ~* 'Orange County|Irvine|Anaheim|Los Angeles|Long Beach|Santa Ana|Costa Mesa|El Segundo|Hawthorne|Torrance|Southern California');

-- Reviewed paraphrases only. No raw calls, comments or people records.
create table z2_v95.notes(
 employer text not null, input text not null, source_type text not null,
 published date not null, scope text not null, fact text not null check(length(fact) between 15 and 650),
 url text not null check(url like 'https://%'), historical_only boolean not null default false,
 primary key(employer,input,url),
 check((input,source_type) in (('earnings','prepared_remarks'),('earnings','transcript'),
 ('product','issuer'),('leadership','issuer'),('local_expansion','issuer'),
 ('restructuring','filing'),('restructuring','WARN'),('restructuring','issuer'))));
alter table z2_v95.notes enable row level security;
insert into z2_v95.notes values
 ('Figma','earnings','prepared_remarks','2026-11-04','global, one customer example',
 'Figma described a payments customer extending AI use across design, product and engineering and increasing its spending commitment.',
 'https://s206.q4cdn.com/973901332/files/content_files/Figma-Q3-2026-Prepared-Remarks.pdf',false),
 ('OpenX','leadership','issuer','2026-11-02','corporate',
 'OpenX announced a change in chief executive leadership.',
 'https://www.openx.com/press-releases/openx-appoints-robert-horler-as-chief-executive-officer-to-lead-the-intelligent-ssps-next-phase-of-growth/',false),
 ('Viant Technology','restructuring','filing','2026-12-04','company plan, individual teams unspecified',
 'Viant committed to a plan to reduce headcount by approximately 8%. Completion and local impact are unconfirmed.',
 'https://www.sec.gov/Archives/edgar/data/1828791/000182879126000093/dsp-20261204.htm',false),
 ('Red Bull','restructuring','WARN','2024-11-14','Red Bull North America Inc., Santa Monica only, notice date',
 'A California notice listed eight planned layoffs effective February 2025. Historical affiliate record only.',
 'https://edd.ca.gov/siteassets/files/jobs_and_training/warn/warn-report-for-7-1-2024-to-06-30-2025.pdf#page=16',true);
insert into z2_v95.notes
 select p.employer,case when p.employer='Zoox' then 'local_expansion' else 'product' end,'issuer',
 (n->>'date')::date,case when p.employer='Zoox' then 'Los Angeles testing area' else 'product context only, see stated market' end,
 n->>'fact',n->>'url',false from z2_evidence.packs p join z2_v95.roster r using(company_id)
 cross join lateral (select p.inputs->(case when p.employer='Zoox' then 'organisation' else 'products' end)->'source_note' n) z
 where p.captured='2026-12-27 02:19:36.612285+00' and p.employer in ('Zoox','PlayStation Global','Saviynt','Restaurant365','Verkada','Discord') and n is not null;

create view z2_v95.context with (security_invoker=true) as
 select r.company_id,n.* from z2_v95.roster r join z2_v95.notes n using(employer)
 where not historical_only and published between today-180 and today;

create view z2_v95.questions with (security_invoker=true) as
 select distinct r.company_id,w.topic,w.question,w.published,w.observed,w.site,w.access
 from z2_v95.roster r join z2_workforce.research_notes w using(employer)
 where nullif(trim(w.question),'') is not null and w.observed<=today
 and (w.published is null or w.published<=today);

create view z2_v95.coverage with (security_invoker=true) as
 with channels(input) as (values ('jd'),('department'),('repost'),('earnings'),('product'),
 ('restructuring'),('leadership'),('local_expansion'),('peer'),('workplace')),
 evidence as (
 select company_id,'jd' input,count(*) n from z2_v95.jobs where length(trim(description))>150 group by 1
 union all select company_id,'department',count(distinct day) from z2_v95.daily where inferred_function<>'unknown' group by 1
 union all select company_id,'repost',sum(reactivations) from z2_v95.recurrence group by 1
 union all select company_id,input,count(*) from z2_v95.context group by 1,2
 union all select company_id,'peer',count(distinct peer) from z2_v95.comparisons group by 1
 union all select company_id,'workplace',count(distinct question) from z2_v95.questions group by 1),
 leads as (select company_id,input,count(*) n from z2_v95.leads group by 1,2
 union all select company_id,'repost',count(*) from z2_v95.possible_reposts group by 1)
 select r.company_id,r.employer,c.input,coalesce(e.n,0) records,coalesce(l.n,0) unverified,
 case when coalesce(e.n,0)=0 then case when l.n>0 then 'lead_only' else 'unavailable' end
 when c.input='workplace' then 'question_only'
 when c.input='repost' then 'reactivation_only'
 when c.input='department' then 'inferred'
 when c.input='peer' then 'comparison_only'
 when c.input='jd' then 'posting' else 'context_only' end evidence_use
 from z2_v95.roster r cross join channels c
 left join evidence e on e.company_id=r.company_id and e.input=c.input
 left join leads l on l.company_id=r.company_id and l.input=c.input;

revoke all on all tables in schema z2_v95 from public,anon,authenticated,service_role;
revoke all on all functions in schema z2_v95 from public,anon,authenticated,service_role;
do $$
begin
 if (select count(*) from z2_v95.roster)<>95 or (select count(distinct company_id) from z2_v95.jobs)<>95 then
 raise exception 'unexpected roster or missing listings'; end if;
 if exists(select from (values ('anon'),('authenticated'),('service_role')) a(role_name)
 where has_schema_privilege(role_name,'z2_v95','usage')) then raise exception 'Unexpected grants'; end if;
end $$;
select count(*) as private_employers from z2_v95.roster;
