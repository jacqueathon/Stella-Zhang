with batch as materialized (
 select j.* from public.jobs j where nullif(description,'') is not null and not exists
 (select 1 from career_feed.job_versions v where v.job_id=j.id)
 order by j.id limit 200 for update of j skip locked
), stored as materialized (select career_feed.capture_job(j::public.jobs) from batch j)
select count(*) n from stored;
