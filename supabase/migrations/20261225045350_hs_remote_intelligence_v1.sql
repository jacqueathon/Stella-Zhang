create schema hs_remote;
revoke all on schema hs_remote from public, anon, authenticated, service_role;
create table hs_remote.scans (
 id bigint generated always as identity primary key, source_id uuid not null,
 observed timestamptz not null, listed int not null, selected int not null,
 unique(source_id,observed)
);
create table hs_remote.versions (
 id bigint generated always as identity primary key, source_id uuid not null,
 external_id text not null, fingerprint bytea not null, payload jsonb not null,
 unique(source_id,external_id,fingerprint)
);
create table hs_remote.seen (
 scan bigint references hs_remote.scans, version bigint references hs_remote.versions,
 primary key(scan,version)
);
alter table hs_remote.scans enable row level security;
alter table hs_remote.versions enable row level security;
alter table hs_remote.seen enable row level security;

create function public.hs_remote_save(board uuid, observed_at timestamptz, listed_count int, items jsonb)
returns int language plpgsql security definer set search_path='' as $$
declare sid bigint; n int:=jsonb_array_length(items);
begin
 if not exists(select from public.collector_sources where id=board and enabled and validation_status='verified'
   and provider in ('lever','greenhouse','ashby','smartrecruiters') and listed_count between n and max_jobs)
   or observed_at not between now()-interval '3 hours' and now()+interval '2 minutes'
   or n<>(select count(distinct j->>'external') from jsonb_array_elements(items) j)
   or exists(select from jsonb_array_elements(items) j where
     coalesce(j->>'scope','') not in ('us','ca') or coalesce(j->>'url','') !~ '^https://(jobs[.]lever[.]co|jobs[.]ashbyhq[.]com|boards[.]greenhouse[.]io|job-boards[.]greenhouse[.]io|jobs[.]smartrecruiters[.]com)/'
     or coalesce(j->>'title','')='' or coalesce(j->>'description','')='')
 then raise exception 'Invalid remote batch'; end if;
 insert into hs_remote.scans(source_id,observed,listed,selected) values(board,observed_at,listed_count,n)
 on conflict do nothing returning id into sid;
 if sid is null then return 0; end if;
 insert into hs_remote.versions(source_id,external_id,fingerprint,payload)
 select board,j->>'external',sha256(convert_to(j::text,'UTF8')),j from jsonb_array_elements(items) j
 on conflict do nothing;
 insert into hs_remote.seen
 select sid,v.id from jsonb_array_elements(items) j join hs_remote.versions v
 on v.source_id=board and v.external_id=j->>'external' and v.fingerprint=sha256(convert_to(j::text,'UTF8'));
 return n;
end $$;
revoke all on function public.hs_remote_save from public,anon,authenticated,service_role;
grant execute on function public.hs_remote_save to service_role;

create view hs_remote.latest as
 select distinct on (source_id) * from hs_remote.scans order by source_id,observed desc;
create function public.hs_remote_jobs(scope text, keywords text default '',place text default '',company text default '',page_number int default 1,h1b text default '')
returns jsonb language sql stable security definer set search_path='' as $$
 with listings as materialized (
 select distinct on (v.payload->>'url') c.employer_name employer,
 split_part(split_part(c.company_website,'://',2),'/',1) domain,
 v.payload->>'title' title,v.payload->>'location' location,v.payload->>'url' url,
 s.observed,v.id version_id
 from hs_remote.latest s join public.collector_sources c on c.id=s.source_id
 join hs_remote.seen a on a.scan=s.id join hs_remote.versions v on v.id=a.version
 where c.enabled and c.validation_status='verified' and s.observed>now()-interval '24 hours'
 and (scope='us' or (scope='ca' and v.payload->>'scope'='ca'))
 and (coalesce(h1b,'')='' or exists(select from public.atlas_h1b_summary() h where h.employer=c.employer_name
 and ((h1b='new' and h.new_employment>0) or (h1b='any' and h.approvals>0))))
 order by v.payload->>'url',s.observed desc,v.id desc
 ), matches as materialized (
 select * from listings l where strpos(lower(l.title||' '||l.employer),lower(left(trim(keywords),100)))>0
 and strpos(lower(l.location),lower(left(trim(place),80)))>0 and (company='' or l.employer=company)
 ), batch as (
 select * from matches order by observed desc,version_id limit 20 offset ((greatest(1,least(page_number,100000))-1)*20)
 )
 select jsonb_build_object('total',(select count(*) from matches),'updated',(select max(observed) from listings),
 'employers',(select coalesce(jsonb_agg(distinct employer order by employer),'[]') from listings),
 'rows',(select coalesce(jsonb_agg(to_jsonb(b)||jsonb_build_object('remoteText',v.payload->>'description') order by b.observed desc,b.version_id),'[]')
 from batch b join hs_remote.versions v on b.version_id=v.id))
$$;
revoke all on function public.hs_remote_jobs from public,anon,authenticated,service_role;
grant execute on function public.hs_remote_jobs to authenticated;

-- Six complete UTC dates. Require comparable scans on every scan_day.
create view hs_remote.trends as
with days as (
 select company_id,(checked at time zone 'UTC')::date scan_day,
 count(*) samples,sum(first_observed) filter(where prior_at is not null) discoveries,
 (array_agg(total order by checked desc))[1] inventory
 from atlas_metrics.scans
 where checked >= (((now() at time zone 'UTC')::date-6)::timestamp at time zone 'UTC')
 and checked < (((now() at time zone 'UTC')::date)::timestamp at time zone 'UTC')
 group by 1,2
), paired as (
 select company_id,max(scan_day) through_utc,
 sum(discoveries) filter(where scan_day<(now() at time zone 'UTC')::date-3) previous_three,
 sum(discoveries) filter(where scan_day>=(now() at time zone 'UTC')::date-3) latest_three,
 (array_agg(inventory order by scan_day desc))[1] latest_inventory,
 (array_agg(inventory order by scan_day desc))[4] prior_inventory,min(samples) min_samples
 from days group by 1 having count(*)=6 and min(samples)>=2 and count(discoveries)=6
)
select c.name employer,p.*,latest_three-previous_three discovery_change,
 latest_inventory-prior_inventory inventory_change,
 case when latest_three>previous_three and latest_inventory>prior_inventory then 'both rising'
 when latest_three<previous_three and latest_inventory<prior_inventory then 'both falling'
 else 'mixed or flat' end signal
from paired p join public.companies c on c.id=p.company_id;

create view hs_remote.dashboard as
with counts as (
 select count(*) expected,count(s.id) attempted_successfully,
 count(*) filter(where s.observed>=now()-interval '10 hours') fresh,
 coalesce(sum(s.selected) filter(where s.observed>=now()-interval '24 hours'),0) remote_selections,
 max(s.observed) last_remote
 from public.collector_sources c left join hs_remote.latest s on c.id=s.source_id
 where c.enabled and c.validation_status='verified' and c.provider in ('lever','greenhouse','ashby','smartrecruiters')
), guard as (select checked,summary from hs_guard.health order by checked desc limit 1)
select counts.*,g.checked guard_checked,g.summary,
 array_remove(array[
 case when g.checked is null or g.checked<now()-interval '2 hours' then 'Verification overdue' end,
 case when (g.summary->>'missing_heartbeat')::boolean then 'Regional collector overdue' end,
 case when (g.summary->>'coverage_gaps')::int>0 then 'Employer coverage gaps' end,
 case when (g.summary->>'failed_24h')::int>0 or (g.summary->>'stuck_runs')::int>0 then 'Review failed or stalled runs' end,
 case when fresh<expected then 'Remote coverage incomplete or stale' end
 ],null) alerts
from counts left join guard g on true;

create table hs_remote.reports(generated timestamptz primary key default now(),dashboard jsonb,trends jsonb);
alter table hs_remote.reports enable row level security;
create function hs_remote.report() returns void language sql set search_path='' as $$
 insert into hs_remote.reports(dashboard,trends)
 select to_jsonb(d),(select coalesce(jsonb_agg(t order by employer),'[]') from hs_remote.trends t)
 from hs_remote.dashboard d on conflict do nothing
$$;
revoke all on function hs_remote.report from public,anon,authenticated,service_role;
create view hs_remote.alerts as select generated,dashboard->'alerts' alerts from hs_remote.reports
 where jsonb_array_length(dashboard->'alerts')>0;
create function public.hs_remote_alerts() returns text[] language sql stable security definer set search_path='' as $$
 select alerts from hs_remote.dashboard
$$;
revoke all on function public.hs_remote_alerts from public,anon,authenticated,service_role;
grant execute on function public.hs_remote_alerts to service_role;
select cron.schedule('hs-remote-report-v1','27 6 * * *','select hs_remote.report()');
