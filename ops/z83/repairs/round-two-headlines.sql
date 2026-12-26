-- Bind $1 as a private JSON array from a trusted reviewer only. Never use raw search output.
-- Each object has q, id, headline, publisher, dt (feed date), url and checked.
-- Check publisher domain and exact title first. checked=true also requires matching page date.
-- Links are untrusted reviewer leads. Never auto-fetch, render or count as hiring evidence.
with links as (select * from jsonb_to_recordset($1::jsonb) as x(q int,id bigint,url text,publisher text,headline text,dt date,checked boolean)), matched as (
 select w.q,w.id,'publisher_lead' method,jsonb_build_object('url',x.url,'feed_date',x.dt,'verification',case when x.checked then 'page_title_date' else 'indexed' end,'pass','second','review_use',true) proposal
 from atlas83.work w join (select 7 q,id,company_id,version_id from atlas_v7.tasks union all select 8,id,company_id,version_id from atlas_v8.tasks) t using(q,id) join atlas_intel.document_versions v on v.id=t.version_id join public.companies c on c.id=t.company_id join z83_repairs.held r on r.q=w.q and r.id=w.id
 join links x on x.q=w.q and x.id=w.id
 join atlas83.inputs i on i.q=w.q and i.id=w.id
 where r.category='headline' and r.grouped_with is null and r.flags=array['publisher_review']
 and i.state='draft' and w.original='draft' and i.changed=w.stamp and i.src->>'text'=v.title
 and x.headline=v.title and x.publisher=v.metadata->>'publisher' and x.dt=v.published_at::date
 and x.url ~ '^https://[A-Za-z0-9.-]+/[^?#[:space:]]+$' 
 and r.input_hash=encode(sha256(convert_to(w.candidate::text,'UTF8')),'hex')
 and r.source_hash=encode(sha256(convert_to(v.title,'UTF8')),'hex')
 and w.state='candidate' 
) insert into z83_repairs.suggestions(q,id,method,proposal)
select * from matched on conflict(q,id) do nothing;
