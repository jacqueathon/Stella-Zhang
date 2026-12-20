create table atlas_metrics.pro_runs (
 provider text not null check(provider in ('lever','ashby','greenhouse','smartrecruiters','jobright','linkedin_archive')),
 observed date not null check(observed between '2024-01-01' and '2026-12-31'),
 reference text not null, revision text not null, matched integer not null, added integer not null,
 processed_at timestamptz not null default now(), primary key(provider,observed)
);
create table atlas_metrics.pro_vacancies (
 provider text not null, native text not null, employer text not null, company_id uuid not null,
 title text not null, locations text not null, url text not null, category text not null
 check(category in ('marketing','finance','analytics','technology','operations')),
 reported date, observed date not null, last_observed date not null,
 primary key(provider,native), foreign key(provider,observed) references atlas_metrics.pro_runs,
 check(reported between '2024-01-01' and observed), check(observed<=last_observed)
);
alter table atlas_metrics.pro_runs enable row level security;
alter table atlas_metrics.pro_vacancies enable row level security;
revoke all on atlas_metrics.pro_runs,atlas_metrics.pro_vacancies from public,anon,authenticated;

create table atlas_metrics.pro_sightings (
 provider text not null,native text not null,observed date not null,
 primary key(provider,native,observed),
 foreign key(provider,native) references atlas_metrics.pro_vacancies,
 foreign key(provider,observed) references atlas_metrics.pro_runs
);
alter table atlas_metrics.pro_sightings enable row level security;
revoke all on atlas_metrics.pro_sightings from public,anon,authenticated;

-- Snapshot presence is not a new opening. Report sources independently.
create view atlas_metrics.professional_coverage with (security_invoker=true) as
select c.company_id,c.employer,c.q,c.reports,c.surviving,p.observed_roles,p.functions
from atlas_metrics.discovery_coverage c left join (
 select company_id,date_trunc('quarter',s.observed::timestamp)::date q,
 count(distinct (v.provider,v.native)) observed_roles,count(distinct category) functions
 from atlas_metrics.pro_vacancies v join atlas_metrics.pro_sightings s using(provider,native) group by 1,2
) p using(company_id,q);
revoke all on atlas_metrics.professional_coverage from public,anon,authenticated;

create function public.professional_plan() returns jsonb language sql stable security definer set search_path='' as $$
select jsonb_build_object('boards',(
 select jsonb_agg(jsonb_build_object('employer',s.employer_name,'token',s.board_token,
 'provider',s.provider,'prior',h.prior,'covered',h.covered)) from public.collector_sources s
 join (select employer,count(*) filter(where reports is not null or surviving is not null) prior,
 count(*) filter(where reports is not null or surviving is not null or observed_roles is not null) covered
 from atlas_metrics.professional_coverage group by employer) h on h.employer=s.employer_name
 where s.enabled and s.validation_status='verified'
 ),'done',coalesce((select jsonb_agg(provider||'/'||observed::text) from atlas_metrics.pro_runs),'[]'::jsonb))
$$;

create function public.record_professional(batch jsonb) returns integer language plpgsql security definer set search_path='' as $$
declare
 src text := batch->>'provider';
 stamp date := (batch->>'observed')::date;
 n integer;
begin
 if stamp>current_date or jsonb_typeof(batch->'rows') is distinct from 'array'
 or jsonb_array_length(batch->'rows')>10000 then raise exception 'Invalid professional snapshot'; end if;
 perform pg_advisory_xact_lock(2026121952);
 insert into atlas_metrics.pro_runs(provider,observed,reference,revision,matched,added)
 values(src,stamp,batch->>'reference',batch->>'revision',jsonb_array_length(batch->'rows'),0)
 on conflict do nothing;
 if not found then return 0; end if;
 with matches as (
 select distinct on (r.native) r.*,b.company_id from jsonb_to_recordset(batch->'rows')
 as r(employer text,native text,title text,locations text,url text,category text,reported date)
 join (select distinct company_id,employer from atlas_metrics.history_baseline) b using(employer)
 where length(trim(r.title))>0 and length(trim(r.locations))>0 and r.url ~ '^https://[^[:space:]]+$'
 and length(r.native)>0 and (src in ('jobright','linkedin_archive') or exists(
 select from public.collector_sources s where s.enabled and s.validation_status='verified'
 and s.provider=src and s.employer_name=r.employer and split_part(r.native,':',1)=src
 and lower(split_part(r.native,':',2))=lower(s.board_token)))
 order by r.native,r.title
 ), added as (
 insert into atlas_metrics.pro_vacancies(provider,native,employer,company_id,title,locations,url,category,reported,observed,last_observed)
 select src,native,employer,company_id,title,locations,url,category,reported,stamp,stamp from matches
 on conflict(provider,native) do nothing returning 1)
 select count(*) into n from added;
 -- Use the earliest sampled metadata even when the archive arrives out of order.
 update atlas_metrics.pro_vacancies v set
 last_observed=greatest(v.last_observed,stamp),observed=least(v.observed,stamp),
 title=case when stamp<v.observed then r.title else v.title end,
 category=case when stamp<v.observed then r.category else v.category end,
 locations=case when stamp<v.observed then r.locations else v.locations end,
 url=case when stamp<v.observed then r.url else v.url end,
 reported=case when stamp<v.observed then r.reported else v.reported end
 from jsonb_to_recordset(batch->'rows') as r(employer text,native text,title text,locations text,url text,category text,reported date)
 where v.provider=src and v.native=r.native and v.employer=r.employer
 and r.url ~ '^https://[^[:space:]]+$' and (stamp<v.observed or stamp>v.last_observed);
 insert into atlas_metrics.pro_sightings(provider,native,observed)
 select distinct src,r.native,stamp from jsonb_to_recordset(batch->'rows') as r(native text,employer text)
 join atlas_metrics.pro_vacancies v on v.provider=src and v.native=r.native and v.employer=r.employer;
 update atlas_metrics.pro_runs set added=n where provider=src and observed=stamp;
 return n;
end $$;
revoke all on function public.professional_plan(),public.record_professional(jsonb) from public,anon,authenticated;
grant execute on function public.professional_plan(),public.record_professional(jsonb) to service_role;
