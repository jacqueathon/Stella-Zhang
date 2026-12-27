with packet as (
 select convert_from(decode('PACK_HEX','hex'),'UTF8')::jsonb p,
 (now() at time zone 'America/Los_Angeles')::date today
), roster as (
 select c.id,c.name,lower(trim(c.industry)) sector,r.titles
 from packet cross join lateral jsonb_to_recordset(p->'roster') r(name text,titles jsonb)
 join public.companies c on c.name=r.name
), listings as materialized (
 select j.company_id id,j.id job,l.title,l.url,l.location,l.observed,j.description,
 r.titles ? left(trim(l.title),160) selected,
 case
 when l.title ~* 'information security|cybersecurity|service desk' then 'IT and security'
 when l.title ~* 'lab tech|laboratory' then 'laboratory'
 when l.title ~* 'leasing consultant|property manager|custodian' then 'property and facilities'
 when l.title ~* 'customer success|customer support' then 'customer success'
 when l.title ~* 'project analyst|project manager' then 'project management'
 when l.title ~* 'investment|loan officer|FP&A|tax manager' then 'finance'
 when l.title ~* 'CRM analyst|marketing|campaign|brand manager|social media' then 'marketing'
 when l.title ~* 'account executive|sales|business development' then 'sales'
 when l.title ~* 'finance|accountant|accounting|financial|controller' then 'finance'
 when l.title ~* 'legal|counsel|paralegal' then 'legal'
 when l.title ~* 'human resources|recruiter|talent acquisition' then 'people'
 when l.title ~* 'data scientist|analytics|data analyst' then 'analytics'
 when l.title ~* 'engineer|developer' then 'engineering'
 when l.title ~* 'operations|logistics|supply chain' then 'operations'
 when l.title ~* 'product manager|product management' then 'product'
 when l.title ~* 'designer' then 'design' end fn
 from career_feed.listings l join public.jobs j on j.id=l.id join roster r on r.id=j.company_id
 where exists(select 1 from public.job_source_records s
 where s.job_id=j.id and s.permission_status='verified')
), roles as (
 select id,jsonb_agg(jsonb_build_object('job',job,'title',title,'url',url,'location',location,
 'observed',observed,'description',description,'inferred_function',fn) order by title,job) items
 from listings where selected and length(trim(description))>0 group by id
), functions as (
 select id,jsonb_object_agg(coalesce(fn,'unclassified'),n) counts from
 (select id,fn,count(*) n from listings group by id,fn) f group by id
), daily as materialized (
 select j.company_id id,(s.observed_at at time zone 'America/Los_Angeles')::date dt,
 count(distinct s.job_id) n from public.job_snapshots s join public.jobs j on j.id=s.job_id
 join roster r on r.id=j.company_id cross join packet
 where s.is_active and s.observed_at>=((today-90)::timestamp at time zone 'America/Los_Angeles')
 and s.observed_at<(today::timestamp at time zone 'America/Los_Angeles') group by 1,2
), history as (
 select id,jsonb_agg(jsonb_build_array(dt,n) order by dt) days from daily group by id
), archive as (
 select company_id id,jsonb_agg(jsonb_build_array(snapshot_date,title,source_url) order by snapshot_date,archive_id) samples
 from atlas_metrics.archive_ads group by company_id
), peers as (
 select a.id,jsonb_agg(jsonb_build_object('peer',b.name,'sector',a.sector,'date',x.dt,
 'own_ads',x.n,'peer_ads',y.n) order by b.name) comparisons
 from roster a join roster b on a.sector=b.sector and a.id<>b.id
 join daily x on x.id=a.id join daily y on y.id=b.id and y.dt=x.dt cross join packet
 where x.dt=today-1 and a.sector not in ('','unknown','other') group by a.id
), topics as materialized (
 select h.company_id id,h.published_at dt,h.title,h.canonical_url url,
 case when h.title ~* 'earnings|financial results|quarterly results|revenue|guidance' then 'results'
 when h.title ~* 'expan(sion|ds?)|restructur|layoff|job cuts|new facility|acquisition|new office' then 'organisation'
 when h.title ~* 'launch|unveil|campaign|introduces|rolls out|debuts' then 'products' end topic
 from atlas_intel.pending_headlines h join roster r on h.company_id=r.id cross join packet
 where h.published_at between now()-interval '120 days' and now()
 and strpos(lower(h.title),lower(r.name))>0
 and h.canonical_url !~* '(reddit[.]com|glassdoor[.])'
 and (r.name<>'Reddit' or h.title ~* 'RDDT|Reddit Inc')
), leads as (
 select id,topic,jsonb_agg(jsonb_build_object('date',dt,'headline',title,'url',url) order by dt desc,url) items
 from (select *,row_number() over(partition by id,topic order by dt desc,url) rn from topics where topic is not null) h
 where rn<=5 group by id,topic
), notes as (
 select r.id,v->>'topic' topic,v from roster r cross join packet
 cross join lateral (select p->'notes'->r.name v) q
 where (v->>'date')::date between today-120 and today
), signals as (
 select id,jsonb_object_agg(topic,jsonb_strip_nulls(jsonb_build_object('source_note',v,'unreviewed_leads',items))) info
 from notes full join leads using(id,topic) group by id
), filings as (
 select r.id,jsonb_agg(jsonb_build_object('form',v.metadata->>'form','filed',v.metadata->>'filed',
 'url',d.canonical_url) order by v.metadata->>'filed' desc,d.id) refs
 from (values ('Figma','1579878'),('FIGS','1846576'),('Match Group','891103'),
 ('MediaAlpha','1818383'),('Rexford Industrial','1571283'),('Rocket Lab','1819994'),
 ('The Trade Desk','1671933'),('Veeva Systems','1393052'),('Viant Technology','1828791'),
 ('ZipRecruiter','1617553')) m(employer,cik)
 join roster r on r.name=m.employer join atlas_intel.document_versions v on v.metadata->>'cik'=m.cik
 join atlas_intel.documents d on d.id=v.document_id cross join packet
 where v.metadata->>'form' in ('10-Q','10-K','8-K')
 and (v.metadata->>'filed')::date between today-120 and today group by r.id
), packs as materialized (
 select (p->>'as_of')::date roster_date,r.id,r.name,coalesce(p->'links'->r.name,'{}'),jsonb_build_object(
 'roles',roles.items,'functions',functions.counts,'history',jsonb_build_object('observed_ads',history.days,'archive_samples',archive.samples),
 'peers',peers.comparisons,'results',nullif(coalesce(info->'results','{}') ||
 case when refs is null then '{}'::jsonb else jsonb_build_object('filing_links',refs) end,'{}'),'organisation',info->'organisation',
 'products',info->'products','workforce',p->'workforce'->r.name,'sentiment',null) inputs
 from roster r cross join packet left join roles using(id) left join functions using(id)
 left join history using(id) left join archive using(id) left join peers using(id) left join signals using(id) left join filings using(id)
), saved as (
 insert into z2_evidence.packs(roster_date,company_id,employer,review_links_only,inputs)
 select * from packs where not exists (
 select r.id,t from roster r cross join lateral jsonb_array_elements_text(r.titles) t
 except
 select id,left(trim(title),160) from listings where selected and length(trim(description))>0)
 and (select count(*)=95 and count(distinct name)=95 from packs)
 returning inputs
)
select count(*) employers,sum(jsonb_array_length(nullif(inputs->'roles','null'))) roles,
 count(nullif(inputs->'roles','null')) descriptions,
 count(*) filter(where (inputs->'functions')-'unclassified'<>'{}') functions,
 count(inputs#>'{history,observed_ads,0}') history,
 count(inputs#>'{history,archive_samples,0}') archived,
 count(inputs#>'{peers,0}') peers,count(inputs#>'{workforce,delta}' #>> '{}') changes,
 count(nullif(inputs->'results','null')) results,count(nullif(inputs->'organisation','null')) organisation,
 count(nullif(inputs->'products','null')) products from saved;
