-- No writes to public.jobs, live feeds, collector settings, or forecast inputs.
create table atlas_metrics.history_snapshots (
 repository text not null check (repository in ('Summer2026-Internships','New-Grad-Positions')),
 cutoff date not null check(cutoff between date '2024-01-01' and date '2026-12-31'),
 revision text not null check (revision ~ '^[0-9a-f]{40}$'),
 observed date not null check(observed<=cutoff),
 matched integer not null, added integer not null, processed_at timestamptz not null default now(),
 primary key(repository,cutoff)
);
alter table atlas_metrics.history_snapshots enable row level security;
revoke all on atlas_metrics.history_snapshots from public,anon,authenticated;

create view atlas_metrics.discovery_coverage with (security_invoker=true) as
with cohort as (
 select distinct company_id,employer from atlas_metrics.history_baseline
), periods as (
 select d::date as q from generate_series(timestamp '2024-01-01',timestamp '2026-10-01',interval '3 months') d
), ads as (
 select company_id,date_trunc('quarter',reported_date::timestamp)::date q,count(*) as reports
 from atlas_metrics.archive_ads group by 1,2
), published as (
 select company_id,date_trunc('quarter',event_at at time zone 'America/Los_Angeles')::date q,count(*) as surviving
 from atlas_metrics.board_evidence where applied group by 1,2
)
select c.company_id,c.employer,p.q,a.reports,b.surviving
from cohort c cross join periods p
left join ads a on a.company_id=c.company_id and a.q=p.q
left join published b on b.company_id=c.company_id and b.q=p.q;
revoke all on atlas_metrics.discovery_coverage from public,anon,authenticated;

create function public.history_discovery_plan() returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('companies',(
  select jsonb_object_agg(employer,quarters) from (
   select employer,coalesce(jsonb_agg(to_char(q,'YYYY"Q"Q') order by q)
    filter(where reports is not null or surviving is not null),'[]'::jsonb) quarters
   from atlas_metrics.discovery_coverage group by employer
  ) stats
 ), 'done',coalesce((select jsonb_agg(jsonb_build_array(repository,cutoff)) from atlas_metrics.history_snapshots),'[]'::jsonb))
$$;

create function public.save_history_snapshot(batch jsonb) returns integer
language plpgsql security definer set search_path='' as $$
declare
 repo text := batch->>'repo';
 cap date := (batch->>'cutoff')::date;
 seen date := (batch->>'observed')::date;
 rev text := batch->>'revision';
 n integer;
begin
 if cap>current_date or jsonb_typeof(batch->'rows') is distinct from 'array'
    or jsonb_array_length(batch->'rows')>5000 then raise exception 'Invalid archive batch'; end if;
 perform pg_advisory_xact_lock(2026121949);
 if exists(select 1 from atlas_metrics.history_snapshots where repository=repo and cutoff=cap) then return 0; end if;
 insert into atlas_metrics.history_snapshots(repository,cutoff,revision,observed,matched,added)
 values(repo,cap,rev,seen,jsonb_array_length(batch->'rows'),0);
 with eligible as (
  select c.company_id,r.*,regexp_replace(regexp_replace(r.source_url,'[?&](gh_src|gh_jid|utm_[a-z_]+|ref)=[^&]*','','gi'),'^https://job-boards[.]greenhouse[.]io/','https://boards.greenhouse.io/') canonical
  from jsonb_to_recordset(batch->'rows') as r(employer text,archive_id text,reported_date date,title text,locations text,source_url text)
  join (select distinct company_id,employer from atlas_metrics.history_baseline) c using(employer)
  where r.reported_date between date '2024-01-01' and seen and r.source_url ~ '^https://[^[:space:]]+$'
   and r.archive_id ~ '^[a-f0-9-]{36}$' and length(trim(r.title))>0 and length(trim(r.locations))>0
 ), ranked as (
  select e.*,row_number() over(partition by company_id,canonical order by reported_date,archive_id) by_link,
  row_number() over(partition by company_id,lower(title),reported_date,locations order by archive_id) by_title
  from eligible e
 )
 insert into atlas_metrics.archive_ads(repository,archive_id,revision,company_id,employer,title,locations,reported_date,source_url,snapshot_date)
 select repo,e.archive_id,rev,e.company_id,e.employer,e.title,e.locations,e.reported_date,e.source_url,seen
 from ranked e where by_link=1 and by_title=1 and not exists(
  select 1 from atlas_metrics.archive_ads a where a.company_id=e.company_id and (
    a.archive_id=e.archive_id or
    regexp_replace(regexp_replace(a.source_url,'[?&](gh_src|gh_jid|utm_[a-z_]+|ref)=[^&]*','','gi'),'^https://job-boards[.]greenhouse[.]io/','https://boards.greenhouse.io/')=e.canonical or
    (lower(a.title)=lower(e.title) and a.reported_date=e.reported_date and a.locations=e.locations)))
 on conflict(repository,archive_id) do nothing;
 get diagnostics n = row_count;
 update atlas_metrics.history_snapshots set added=n where repository=repo and cutoff=cap;
 return n;
end $$;
revoke all on function public.history_discovery_plan(),public.save_history_snapshot(jsonb) from public,anon,authenticated;
grant execute on function public.history_discovery_plan(),public.save_history_snapshot(jsonb) to service_role;
