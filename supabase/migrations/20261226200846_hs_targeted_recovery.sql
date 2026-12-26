-- Private research only. All previously collected sources are read-only inputs.
create schema hs_recovery;
revoke all on schema hs_recovery from public,anon,authenticated,service_role;

create table hs_recovery.scans(
 provider text not null check(provider in ('New-Grad-Positions','Summer2026-Internships')),
 cutoff date not null, revision text not null check(revision ~ '^[0-9a-f]{40}$'),
 observed date not null check(observed<=cutoff), started timestamptz not null default now(),
 primary key(provider,cutoff)
);
create table hs_recovery.finds(
 provider text not null, cutoff date not null, employer text not null, native uuid not null,
 title text not null, location text not null, reported date not null, url text not null,
 primary key(employer,native), foreign key(provider,cutoff) references hs_recovery.scans
);
alter table hs_recovery.scans enable row level security;
alter table hs_recovery.finds enable row level security;

create table hs_recovery.errors(
 provider text not null, cutoff date not null, failed timestamptz not null default now(),
 reason text not null check(reason in ('download','schema','throttled','unavailable')),
 primary key(provider,cutoff,failed)
);
alter table hs_recovery.errors enable row level security;

create view hs_recovery.clock as
 select date_trunc('quarter',now() at time zone 'America/Los_Angeles')::date boundary;

create view hs_recovery.ads as
with pool as (
 select a.employer,a.native,a.title,a.reported,a.observed,a.url,a.source,a.ad
 from hs_vault.distinct_ads a join atlas_top.targets t on t.name=a.employer
 where atlas_top.local_city(a.location) or exists (
  -- These two imports require a matching OC/LA location at ingestion.
  select from atlas_top.posts p where p.employer=a.employer and p.native=a.native
  and p.source in ('simplify','professional/jobright') and a.source='github/'||p.source
  and p.reported=a.reported and p.title=a.title and p.source_url=a.url)
 union all
 select p.employer,p.native,p.title,p.reported,p.observed,p.source_url,'regional',p.ats_id
 from atlas_top.verified_regional p join atlas_top.targets t on p.employer=t.name
 join atlas_top.posts j on j.employer=p.employer and j.source='regional' and j.native=p.native
 and j.reported=p.reported and j.source_url=p.source_url and j.title=p.title
 union all
 select p.employer,p.native,p.title,p.reported,p.observed,p.source_url,'prior','simplify/'||p.native
 from atlas_top.poster_history p join atlas_top.targets t on p.employer=t.name
 union all
 select f.employer,f.native::text,f.title,f.reported,s.observed,f.url,s.provider,'simplify/'||f.native
 from hs_recovery.finds f join hs_recovery.scans s using(provider,cutoff)
), valid as (
 select distinct on (employer,ad) *,
  regexp_replace(lower(split_part(split_part(url,'?',1),'#',1)),'^https://job-boards\.greenhouse\.io/','https://boards.greenhouse.io/') link,
  trim(regexp_replace(lower(title),'[^a-z0-9]+',' ','g')) norm
 from pool cross join hs_recovery.clock
 where reported>=boundary-interval '5 years' and reported<boundary and reported<=observed
 and observed<=(now() at time zone 'UTC')::date and native<>'' and length(trim(title))>=3
 and url ~ '^https://[^[:space:]/]+/[^[:space:]]+'
 order by employer,ad,observed,reported,source,title
), links as (
 select distinct on(employer,rtrim(link,'/')) * from valid where norm<>''
 order by employer,rtrim(link,'/'),observed,reported,source,native
)
select distinct on(employer,reported,norm) employer,reported,source,native,
 case when title ~* '\m(interns?|internships?|co[ -]?op|new grad(uate)?s?|recent graduates?|graduate (program(me)?|trainee)|early careers?|university grad(uate)?s?)\M'
 then 'early'
 when atlas_forecast.role_id(title) in (0,21,2,3,1,8,11,22,18) then 'professional'
 else 'other' end cohort
from links order by employer,reported,norm,observed,source,native;

create view hs_recovery.history as
with volumes as materialized (
 select employer,date_trunc('quarter',reported)::date q,count(*) total,
 count(*) filter(where cohort='early') early,count(*) filter(where cohort='professional') professional
 from hs_recovery.ads group by 1,2
)
select t.name employer,d::date q,v.total,v.early,v.professional,
 d>=boundary-interval '1 year' recent
from atlas_top.targets t cross join hs_recovery.clock
cross join lateral generate_series(boundary-interval '5 years',boundary-interval '3 months',interval '3 months') d
left join volumes v on v.employer=t.name and v.q=d::date;

create function public.hs_recovery_plan_v1() returns jsonb language sql security definer
set search_path='' set jit=off as $$
with budget as materialized (select pg_database_size(current_database())<325000000 ok), grid as materialized (
 select h.*,a.q is null as gap,count(a.q) filter(where h.recent) over(partition by h.employer) covered
 from hs_recovery.history h left join atlas_auto.panel a
 on a.employer=h.employer and a.q=h.q and a.active
), gaps as (
 select employer,q,recent,provider,covered,gap,
 count(*) filter(where recent) over(partition by employer,provider) missing
 from grid cross join (values('New-Grad-Positions'),('Summer2026-Internships')) p(provider)
 where (provider='New-Grad-Positions' and (gap or coalesce(professional,0)=0))
 or coalesce(early,0)=0
), slots as (
 select g.*, (q+interval '14 days'+m*interval '1 month')::date cutoff
 from gaps g cross join generate_series(0,2) m
), next as (
 select provider,cutoff,q,employer from slots x
 where not exists(select from hs_recovery.scans s where s.provider=x.provider and s.cutoff=x.cutoff)
 and (select ok from budget)
 and not exists(select from hs_recovery.errors where reason='throttled' and failed>now()-interval '24 hours')
 and not exists(select from hs_recovery.errors e where e.provider=x.provider and e.cutoff=x.cutoff
 group by provider,cutoff having count(*)>=3 or max(failed)>now()-interval '7 days')
 order by recent desc,(covered=3 and gap) desc,(provider='New-Grad-Positions' and gap) desc,missing,q desc,cutoff desc,provider,employer limit 1
)
select jsonb_build_object('slot',(select to_jsonb(n) from next n),
 'targets',(select jsonb_object_agg(name,aliases) from atlas_top.targets),
 'capacity',pg_database_size(current_database())<325000000)
$$;

create function public.hs_recovery_append_v1(batch jsonb) returns integer
language plpgsql security definer set search_path='' set jit=off as $$
declare
 p text:=batch->>'provider';
 d date:=(batch->>'cutoff')::date;
 obs date:=(batch->>'observed')::date;
 n integer;
begin
 if not pg_try_advisory_xact_lock(hashtext('hs_recovery.append')) or
 pg_database_size(current_database())>=325000000 then raise exception 'Busy or at capacity'; end if;
 if p is null or p not in ('New-Grad-Positions','Summer2026-Internships') or d is null
 or extract(day from d)<>15 or d>=(select boundary from hs_recovery.clock)
 or d<(select boundary from hs_recovery.clock)-interval '5 years' then raise exception 'Invalid slot'; end if;
 if exists(select from hs_recovery.scans where provider=p and cutoff=d) then return 0; end if;
 if batch ? 'error' then
  insert into hs_recovery.errors(provider,cutoff,reason) values(p,d,batch->>'error');
  return 0;
 end if;
 if obs is null or obs>d or obs<d-31 or jsonb_typeof(batch->'rows') is distinct from 'array'
 or jsonb_array_length(batch->'rows')>2000 then raise exception 'Invalid snapshot'; end if;
 insert into hs_recovery.scans(provider,cutoff,revision,observed) values(p,d,batch->>'revision',obs);
 insert into hs_recovery.finds(provider,cutoff,employer,native,title,location,reported,url)
 select distinct on(t.name,x.id) p,d,t.name,x.id,trim(x.title),loc,x.reported,x.url
 from jsonb_to_recordset(batch->'rows') x(company text,id uuid,title text,locations text[],reported date,url text)
 join atlas_top.targets t on regexp_replace(lower(x.company),'[^a-z0-9]','','g')=any(t.aliases)
 cross join lateral unnest(x.locations) loc
 where atlas_top.local_city(loc) and length(loc)<=200 and length(trim(x.title)) between 3 and 300
 and x.reported between date_trunc('quarter',d)::date and obs
 and x.url ~ '^https://[a-zA-Z0-9.-]+/[^[:space:]?#]+' and length(x.url)<=800
 and x.url !~ '[?#]' and x.id is not null
 and not exists(select from atlas_top.posts a where a.employer=t.name and a.source='simplify' and a.native=x.id::text)
 and not exists(select from hs_vault.history v where v.employer=t.name and v.native=x.id::text)
 order by t.name,x.id,x.reported,loc
 on conflict do nothing;
 get diagnostics n=row_count;
 return n;
end $$;

create function public.hs_recovery_status_v1() returns jsonb
language plpgsql stable security definer set search_path='' set jit=off as $$
begin
 if not exists(select from hs_ops_monitor.readers where user_id=auth.uid()) then
  raise exception 'Restricted' using errcode='42501';
 end if;
 return jsonb_build_object(
 'boundary',(select boundary from hs_recovery.clock),
 'capacity',pg_database_size(current_database())<325000000,
 'scans',(select count(*) from hs_recovery.scans),
 'finds',(select count(*) from hs_recovery.finds),
 'events',(select jsonb_agg(e order by stamp desc) from (
  select started stamp,provider,cutoff,'Complete' result from hs_recovery.scans
  union all select failed,provider,cutoff,reason from hs_recovery.errors
  order by 1 desc limit 5) e),
 'companies',(select jsonb_agg(r order by employer) from (
   select h.employer,jsonb_agg(jsonb_build_array(h.q,h.professional,h.early,h.total) order by h.q) quarters,
   count(*) filter(where h.recent and exists(select from atlas_auto.panel a where a.employer=h.employer and a.q=h.q and a.active)) production
   from hs_recovery.history h group by h.employer) r)
 );
end $$;

revoke all on all tables in schema hs_recovery from public,anon,authenticated,service_role;
revoke all on function public.hs_recovery_status_v1(),public.hs_recovery_plan_v1(),public.hs_recovery_append_v1(jsonb)
 from public,anon,authenticated,service_role;
grant execute on function public.hs_recovery_status_v1() to authenticated;
grant execute on function public.hs_recovery_plan_v1(),public.hs_recovery_append_v1(jsonb) to service_role;
