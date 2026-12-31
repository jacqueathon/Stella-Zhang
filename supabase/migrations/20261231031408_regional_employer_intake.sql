-- Keep these feeds outside the source list consumed by both legacy collectors.
create schema regional_intake;
revoke all on schema regional_intake from public, anon, authenticated;
grant usage on schema regional_intake to service_role;

create table regional_intake.boards (
  token text primary key check (token ~ '^[A-Za-z0-9_-]+([.][A-Za-z0-9_-]+)*$'),
  provider text not null check (provider in ('greenhouse','lever','ashby','smartrecruiters')),
  company_id uuid not null unique references public.companies(id),
  enabled boolean not null default true,
  last_published timestamptz
);
alter table regional_intake.boards enable row level security;
revoke all on regional_intake.boards from public, anon, authenticated, service_role;
grant select, update(last_published) on regional_intake.boards to service_role;

-- Only previously registered employers can publish. One transaction per batch.
-- No changes to collector_runs, matching rules, release decisions or worker leases.
create function public.publish_regional_jobs(items jsonb)
returns integer language plpgsql security invoker set search_path = '' as $fn$
declare
  r record;
  origin text;
  jid uuid;
  seen timestamptz := statement_timestamp();
  saved integer := 0;
begin
  if items is null or jsonb_typeof(items) <> 'array' or jsonb_array_length(items) not between 1 and 100 then
    raise exception 'Invalid regional batch';
  end if;
  for r in
    select x.*, b.company_id
    from jsonb_to_recordset(items) as x(
      token text, provider text, external_id text, source_url text, title text, location text,
      description text, employment_type text, description_hash text, msba_tracks text[],
      msba_relevance text, seniority text)
    join regional_intake.boards b using (token,provider)
    where b.enabled and not exists (
      select from public.collector_sources s where s.provider=b.provider and lower(s.board_token)=lower(b.token)
        and s.enabled and s.validation_status='verified')
    order by x.token,x.source_url
  loop
    origin := case r.provider
      when 'greenhouse' then 'https://job-boards.greenhouse.io/'||r.token||'/jobs/'
      when 'ashby' then 'https://jobs.ashbyhq.com/'||r.token||'/'
      when 'lever' then 'https://jobs.lever.co/'||r.token||'/'
      when 'smartrecruiters' then 'https://jobs.smartrecruiters.com/'||r.token||'/'
    end;
    if r.provider='greenhouse' and r.source_url='https://boards.greenhouse.io/'||r.token||'/jobs/'||r.external_id then
      origin := 'https://boards.greenhouse.io/'||r.token||'/jobs/';
    end if;
    if r.external_id is null or r.external_id !~ (case when r.provider in ('greenhouse','smartrecruiters')
        then '^[0-9]{1,24}$' else '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$' end)
      or r.source_url is distinct from (origin||r.external_id)
      or coalesce(btrim(r.title),'')='' or coalesce(btrim(r.location),'')=''
      or length(btrim(coalesce(r.description,''))) not between 31 and 250000
      or coalesce(r.description_hash,'') !~ '^[0-9a-f]{64}$' then
      raise exception 'Invalid posting';
    end if;

    insert into public.jobs as j
      (company_id,source_url,source_job_id,title,location,description,employment_type,
       description_hash,last_seen_at,last_changed_at,is_active,msba_tracks,msba_relevance,seniority,classification_version)
    values (r.company_id,r.source_url,r.external_id,r.title,r.location,r.description,r.employment_type,
       r.description_hash,seen,seen,true,r.msba_tracks,r.msba_relevance,r.seniority,1)
    on conflict (source_url) do update set
      title=excluded.title,location=excluded.location,description=excluded.description,
      employment_type=excluded.employment_type,description_hash=excluded.description_hash,
      last_seen_at=seen,is_active=true,inactive_since=null,
      last_changed_at=case when j.description_hash is distinct from excluded.description_hash or not j.is_active
        then seen else j.last_changed_at end,
      msba_tracks=excluded.msba_tracks,msba_relevance=excluded.msba_relevance,
      seniority=excluded.seniority,classification_version=excluded.classification_version
    where j.company_id=r.company_id and j.source_job_id=r.external_id and exists (
      select from public.job_source_records a where a.job_id=j.id and a.source_url=j.source_url
        and a.metadata->>'regional_board'=r.token and a.permission_status='verified')
    returning id into jid;
    if not found then raise exception 'Posting already belongs to another source'; end if;

    insert into public.job_source_records as s
      (job_id,provider,source_url,external_id,attribution_url,capture_method,permission_status,
       last_seen_at,last_status,metadata)
    values (jid,r.provider,r.source_url,r.external_id,r.source_url,'public_api','verified',
       seen,'observed',jsonb_build_object('regional_board',r.token))
    on conflict (source_url) do update set last_seen_at=seen,last_status='observed'
    where s.job_id=jid and s.provider=r.provider and s.external_id=r.external_id
      and s.metadata->>'regional_board'=r.token and s.permission_status='verified';
    if not found then raise exception 'Conflicting attribution'; end if;
    saved := saved + 1;
  end loop;
  if saved <> jsonb_array_length(items) then raise exception 'Unregistered or disabled board'; end if;
  update regional_intake.boards set last_published=seen
    where token in (select value->>'token' from jsonb_array_elements(items));
  return saved;
end $fn$;
revoke all on function public.publish_regional_jobs(jsonb) from public,anon,authenticated;
grant execute on function public.publish_regional_jobs(jsonb) to service_role;
