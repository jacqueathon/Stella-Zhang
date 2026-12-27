select count(*) filter(where has_table_privilege('anon',c.oid,'select') or has_table_privilege('authenticated',c.oid,'select') or has_table_privilege('service_role',c.oid,'select')) exposed, (select count(*) from cron.job) scheduled,(select freshness from z2_monitor.status) heartbeat from pg_class c where relnamespace='z2_v95'::regnamespace and relkind in ('r','v');

select input,count(*) employers,count(*) filter(where records>0) available,count(*) filter(where evidence_use='lead_only') leads_only,sum(unverified) leads from z2_v95.coverage group by 1 order by 1;

with j as materialized (select job_id,company_id,body from z2_v95.descriptions) select count(*) n,count(distinct company_id) employers,count(body) cleaned,count(*) filter(where length(body)>=150) usable,min(length(body)) shortest, count(*) filter(where body~'&[a-z]+;') residual from j;

with examples as materialized (
 select distinct on(employer) employer,job_id,revision from z2_v95.jobs where
 (employer,title) in (('Figma','Account Executive, Enterprise'),('DoorDash','Account Manager, Enterprise Ad Sales'),('Red Bull','Merchandiser (Full Time)')) order by employer,job_id
 ), p as materialized (select *,z2_v95.packet(job_id,revision) v from examples)
 select employer,v#>>'{jd,job_id}'=job_id::text id_ok,length(v#>>'{jd,body}') chars,
 (v#>>'{jd,body}')~*case employer when 'DoorDash' then 'upsell' when 'Figma' then 'sponsorship' else 'rotate' end duty,
 v->>'restructuring' is null no_warn,v->>'department' is null no_history,v#>>'{earnings,0,source_type}' call_source,
 not(v ?| array['leads','review_links_only','comments','score']) isolated from p;

with chosen as materialized (
select distinct on(company_id) company_id,job_id,revision from z2_v95.jobs order by company_id,job_id
), output as materialized (
select company_id,job_id,z2_v95.packet(job_id,revision) v from chosen)
select count(*) employers,count(v) packets,count(*) filter(where v#>>'{jd,job_id}'=job_id::text and v#>>'{jd,company_id}'=company_id::text) exact,
 count(*) filter(where v ?& array['jd','department','repost','earnings','product','restructuring','leadership','local_expansion','peer','workplace']) ten_fields,
 count(*) filter(where v ?| array['raw_review','comments','leads','review_links_only']) leaked
 from output;

select z2_v95.packet(job_id,'stale') is null as stale_rejected,z2_v95.clean('&lt;p&gt;A &amp;amp; B&lt;/p&gt;&lt;script&gt;bad&lt;/script&gt;&lt;p&gt;C&lt;/p&gt;')=E'A & B\nC' as clean from z2_v95.jobs limit 1;
