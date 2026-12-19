-- One-off import reference. Already applied. Dry run only, using reviewed JSON inputs.
-- psql events: array of [board token, provider ID, exact title, canonical URL (SmartRecruiters ID instead for that provider), ISO timestamp].
-- Use only Greenhouse first_published, Lever createdAt converted from milliseconds, SmartRecruiters releasedDate.
-- psql archive: array of [repository, archive ID, commit SHA, employer, title, locations, date, URL, snapshot date].
-- Use the 19 Dec snapshots. Never pass raw text by SQL string interpolation.
begin;
with src as (
 select v->>0 as token,v->>1 as eid,v->>2 as title,v->>3 as url,(v->>4)::timestamptz as dt
 from jsonb_array_elements( :'events'::jsonb) v
), eligible as (
 select l.id,j.company_id,r.provider,s.board_token,x.eid,l.url,l.title,x.dt,l.discovered,
 case r.provider when 'greenhouse' then 'first_published' when 'lever' then 'createdAt' when 'smartrecruiters' then 'releasedDate' end as field,
 count(*) over(partition by l.id) as copies, count(*) over(partition by s.board_token,x.eid) as extcopies
 from career_feed.listings l join public.jobs j on j.id=l.id
 join public.job_source_records r on r.job_id=j.id and regexp_replace(r.source_url,'^http:','https:')=l.url
 join public.collector_sources s on s.employer_name=l.employer and s.provider=r.provider and s.enabled and s.validation_status='verified'
 join src x on x.token=s.board_token and x.title=l.title and (x.eid=r.external_id or (r.external_id is null and r.provider='greenhouse' and split_part(l.url,'?',1)='https://boards.greenhouse.io/'||s.board_token||'/jobs/'||x.eid))
 and x.url=case when r.provider='smartrecruiters' then r.external_id else l.url end
 where j.posted_at is null and r.provider in ('greenhouse','lever','smartrecruiters')
), saved as (
 insert into atlas_metrics.board_evidence(job_id,company_id,provider,board_token,external_id,field,event_at,source_url,title,applied)
 select id,company_id,provider,board_token,eid,field,dt,url,title,field='first_published'
 from eligible where copies=1 and extcopies=1 and dt<=discovered and dt<=now() and dt>='2000-01-01'
 on conflict(job_id) do nothing returning *
), changed as (
 update public.jobs j set posted_at=e.event_at from saved e
 where e.applied and j.id=e.job_id and j.company_id=e.company_id and j.title=e.title and j.posted_at is null
 returning j.id
)
select (select count(*) from saved) evidence,(select count(*) from changed) backfilled;
with src as (
 select v->>0 repo,v->>1 aid,v->>2 revision,v->>3 employer,v->>4 title,v->>5 locations,(v->>6)::date as reported,v->>7 url,(v->>8)::date as snapshot from jsonb_array_elements( :'archive'::jsonb) v
), saved as (
 insert into atlas_metrics.archive_ads(repository,archive_id,revision,company_id,employer,title,locations,reported_date,source_url,snapshot_date)
 select x.repo,x.aid,x.revision,c.company_id,x.employer,x.title,x.locations,x.reported,x.url,x.snapshot from src x
 join atlas_metrics.history_coverage c on c.employer=x.employer
 where x.snapshot<=current_date and x.repo in ('Summer2026-Internships','New-Grad-Positions') and x.url like 'https://%'
 on conflict(repository,archive_id) do nothing returning company_id
) select count(*) archive_rows,count(distinct company_id) companies from saved;
rollback;
