-- Independent, non-public evidence. No dependencies from existing scoring or recovery.
create schema hs_supplement;
revoke all on schema hs_supplement from public,anon,authenticated,service_role;
create table hs_supplement.facts(
 source text not null, identity_key text not null, employer text not null,
 reported date not null, place text not null, file_sha text not null,
 imported timestamptz not null default now(),
 primary key(source,identity_key)
);
alter table hs_supplement.facts enable row level security;
create view hs_supplement.registry as
 select employer,coalesce(aliases,array[regexp_replace(lower(employer),'[^a-z0-9]','','g')]) aliases
 from (select employer from hs_vault.current_employers union select name from atlas_top.targets) a
 left join atlas_top.targets on employer=name;

create function hs_supplement.ingest(payload jsonb) returns int
language plpgsql set search_path='' set jit=off as $$
declare
 feed text:=payload->>'source';
 fingerprint text:=payload->>'digest';
 n integer;
begin
 if pg_database_size(current_database())>=325000000 then raise exception 'Review capacity'; end if;
 if not coalesce((feed='lukebarousse/data_jobs' and fingerprint in
 ('635241ed09ccee18bdae1f83b45f26d6759e0aa2513c529f6190e9054062436c','4f8365f86ac184fc6b212e1f30f754087b3fd2ae55a6606cac8356b77c679d97'))
 or (feed='arshkon/linkedin-job-postings' and fingerprint='f0cf1c6f4e2c61a3340bb0b688481817a88df0023e39997098ad3436de67dce1'),false)
 or jsonb_typeof(payload->'rows') is distinct from 'array' or jsonb_array_length(payload->'rows')>2000
 then raise exception 'Unapproved snapshot'; end if;
 with names as materialized (
   select alias,min(employer) employer from hs_supplement.registry,unnest(aliases) alias
   group by alias having count(distinct employer)=1
 )
 insert into hs_supplement.facts(source,identity_key,employer,reported,place,file_sha)
 select feed,x.identity,n.employer,x.day,x.place,fingerprint
 from jsonb_to_recordset(payload->'rows') x(company text,day date,place text,identity text)
 join names n on n.alias=regexp_replace(lower(x.company),'[^a-z0-9]','','g')
 where atlas_top.local_city(x.place) and x.place ~* '^[^,;]+, (CA|California)$'
 and ((feed='lukebarousse/data_jobs' and x.day between '2023-01-01' and '2023-12-31'
     and x.identity ~ '^[a-f0-9]{64}$')
 or (feed='arshkon/linkedin-job-postings' and x.day between '2023-01-01' and '2024-08-19'
     and x.identity ~ '^[0-9]{6,15}$'
     and not exists(select from hs_vault.history h where h.source='kaggle/arshkon/linkedin-job-postings'
       and h.native=x.identity)))
 on conflict do nothing;
 get diagnostics n=row_count;
 return n;
end $$;

create view hs_supplement.cells as
with grouped as (
 select f.employer,date_trunc('quarter',reported)::date q,
 count(*) filter(where source='lukebarousse/data_jobs') analytics,
 count(*) filter(where source='arshkon/linkedin-job-postings') archive
 from hs_supplement.facts f
 where source<>'arshkon/linkedin-job-postings' or not exists(
   select from hs_vault.history v where v.source='kaggle/arshkon/linkedin-job-postings'
   and v.native=f.identity_key)
 group by 1,2
)
select g.*,case when h.total>0 then 'Existing evidence'
 when h.employer is not null then 'Gap with a lead'
 when t.name is not null then 'Outside window' else 'Outside priority group' end state
from grouped g left join hs_recovery.history h using(employer,q)
left join atlas_top.targets t on t.name=g.employer;

create function public.hs_supplement_status_v1() returns jsonb
language plpgsql stable security definer set search_path='' set jit=off as $$
begin
 if not exists(select from hs_ops_monitor.readers where user_id=auth.uid()) then
   raise exception 'Restricted' using errcode='42501';
 end if;
 return jsonb_build_object('imported',(select max(imported) from hs_supplement.facts),
 'cells',coalesce((select jsonb_agg(c order by (state='Gap with a lead') desc,employer,q)
 from hs_supplement.cells c),'[]'::jsonb));
end $$;
revoke all on all tables in schema hs_supplement from public,anon,authenticated,service_role;
revoke all on all functions in schema hs_supplement from public,anon,authenticated,service_role;
revoke all on function public.hs_supplement_status_v1() from public,anon,authenticated,service_role;
grant execute on function public.hs_supplement_status_v1() to authenticated;
