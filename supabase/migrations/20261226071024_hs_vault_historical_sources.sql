-- Separate from all live workflows. Historical observations are never model labels.
create table hs_vault.history (
 source text, employer text, native text, title text, location text, url text,
 reported date, observed date, basis text not null, captured timestamptz default now(),
 primary key(source,employer,native), check(reported is null or reported<=observed)
);
create table hs_vault.signals(
 provider text, employer text,period text, url text, metric int,
 primary key(provider,employer,period,url)
);
create function hs_vault.gather() returns void language plpgsql set search_path=pg_catalog set lock_timeout='1s' as $$
begin
 if pg_database_size(current_database())>340000000 then raise exception 'Review archive space'; end if;
 insert into hs_vault.history(source,employer,native,title,location,url,reported,observed,basis)
 select 'github/'||a.repository,a.employer,a.archive_id,a.title,a.locations,a.source_url,a.reported_date,a.snapshot_date,'archive posting date'
 from atlas_metrics.archive_ads a where a.reported_date between '2022-01-01' and a.snapshot_date
 union all
 select case v.provider when 'linkedin_archive' then 'kaggle/arshkon/linkedin-job-postings' when 'jobright' then 'github/jobright' else 'huggingface/edwarddgao/open-apply-jobs/'||v.provider end,
 v.employer,v.native,v.title,v.locations,v.url,v.reported,v.observed,'dataset posting date'
 from atlas_metrics.pro_vacancies v where v.reported between '2022-01-01' and v.observed
 and v.provider in ('linkedin_archive','jobright','ashby','greenhouse','lever','smartrecruiters')
 union all
 select 'github/'||p.source,p.employer,p.native,p.title,null,p.source_url,p.reported,p.observed,'archive posting date'
 from atlas_top.posts p where p.source in ('simplify','professional/jobright') and p.reported between '2022-01-01' and p.observed
 union all
 select 'board/'||b.provider,c.name,b.external_id||'/'||b.job_id,b.title,j.location,b.source_url,
 (b.event_at at time zone 'America/Los_Angeles')::date,b.saved_at::date,'first publication'
 from atlas_metrics.board_evidence b join public.companies c on c.id=b.company_id join public.jobs j on j.id=b.job_id
 where b.field='first_published' and b.applied and (b.event_at at time zone 'America/Los_Angeles')::date between '2022-01-01' and b.saved_at::date
 on conflict do nothing;
 insert into hs_vault.signals
 select source,employer_name,period,source_url,certified_lcas from public.employer_signals
 where source in ('dol_lca','uci_fair') and period~'202[2-9]' and source_url is not null and employer_name is not null
 union all select 'uci_merage',employer_name,uci_year::text,uci_url,null from public.employer_discovery_leads
 where uci_year>=2022 and uci_url is not null and employer_name is not null
 on conflict do nothing;
end $$;
revoke all on function hs_vault.gather() from public,anon,authenticated,service_role;
revoke all on all tables in schema hs_vault from public,anon,authenticated,service_role;
create view hs_vault.distinct_ads with(security_invoker=true) as
 select distinct on(employer,ad) * from (
 select h.*,case when source in ('github/jobright','github/professional/jobright') then 'jobright/'||native
 when source in ('github/simplify','github/New-Grad-Positions','github/Summer2026-Internships') then 'simplify/'||native
 when url like 'https://%' then regexp_replace(split_part(split_part(url,'?',1),'#',1),'^https://job-boards[.]greenhouse[.]io/','https://boards.greenhouse.io/')
 else source||'/'||native end as ad
 from hs_vault.history h where reported is not null) x order by employer,ad,observed,source,native;
revoke all on hs_vault.distinct_ads from public,anon,authenticated,service_role;
select hs_vault.gather();
select cron.schedule('vault-preserve-v1','3,33 * * * *',$job$set statement_timeout='30s'; select hs_vault.save()$job$);
select cron.schedule('vault-sources-v1','36 9 * * *',$job$set statement_timeout='25s'; select hs_vault.gather()$job$);
