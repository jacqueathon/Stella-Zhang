-- Read-only snapshot audit for the 265 original partial candidates.
-- Private source selections and reviewer decisions stay in Supabase.
with pool as materialized (select w.* from atlas83.work w left join z83_repairs.held h using(q,id) where w.state='candidate' and h.id is null),t as (select 7 q,id,revision from atlas_v7.tasks union all select 8,id,revision from atlas_v8.tasks), jobs as materialized (select w.*,v.job_id,v.description src,public.explore_job_detail(v.job_id) det,v.revision,l.title,l.employer from pool w join t using(q,id) join career_feed.job_versions v using(revision) join career_feed.listings l on l.id=v.job_id),partial as materialized (select * from jobs where not exists(select from jsonb_array_elements(candidate->'evidence') e where e->>'field' not in ('qualification','duty')) and exists(select from jsonb_array_elements(candidate->'evidence') e where strpos(chr(10)||src||chr(10),chr(10)||(e->>'quote')||chr(10))=0))
select count(*) total, count(y.id) recovered, count(*) filter(where y.id is null) withheld,
 count(*) filter(where p.priority<=1 and y.id is not null) high_recovered,
 count(*) filter(where y.id is not null and (y.input_hash<>encode(sha256(convert_to(p.candidate::text,'UTF8')),'hex')
 or y.source_hash<>encode(sha256(convert_to(p.src,'UTF8')),'hex') or y.revision_key<>p.revision::text
 or p.src is distinct from p.det->>'description')) drift
from partial p left join z83_private.recovered_lines y using(q,id);
