set lock_timeout='750ms';
create schema hydra_intel;
revoke all on schema hydra_intel from public, anon, authenticated;
create table hydra_intel.daily (
  day date not null, company_id uuid not null, openings int not null,
  departments jsonb not null, primary key(day,company_id)
);
create table hydra_intel.profiles (
  company_id uuid primary key, employer text not null, refreshed timestamptz not null,
  openings int not null, first_seen_7d int not null, last_seen timestamptz,
  departments jsonb not null, change_28d int, evidence jsonb not null,
  cik bigint, sec_status text not null, financials_updated timestamptz, quarters jsonb not null
);
alter table hydra_intel.daily enable row level security;
alter table hydra_intel.profiles enable row level security;
revoke all on all tables in schema hydra_intel from public, anon, authenticated;

create function public.hydra_intel_refresh_v2(packet jsonb)
returns jsonb language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare
  registry constant jsonb := $registry$
{
  "Roku": 1428439,
  "MediaAlpha": 1818383,
  "SpaceX": 1181412,
  "DoorDash": 1792789,
  "Reddit": 1713445,
  "Rocket Lab": 1819994,
  "Veeva Systems": 1393052,
  "The Trade Desk": 1671933,
  "Match Group": 891103,
  "ZipRecruiter": 1617553,
  "Figma": 1579878,
  "FIGS": 1846576,
  "Rexford Industrial": 1571283,
  "Viant Technology": 1828791
}
$registry$;
  n int;
begin
  perform set_config('lock_timeout','750ms',true);
  if not pg_try_advisory_xact_lock(284502096) then raise exception 'Hydra Intel already running'; end if;
  if (select sum(pg_database_size(datname)) from pg_database) >= 380*1024*1024 then
    raise exception 'Hydra Intel storage guard';
  end if;
  if packet is null or jsonb_typeof(packet)<>'object' or octet_length(packet::text)>200000
    or (select count(*) from jsonb_object_keys(packet))<>(select count(*) from jsonb_object_keys(registry))
    or exists(select from jsonb_each(packet) where value->'cik' is distinct from registry->key
      or not registry ? key
      or coalesce(value->>'status','') not in ('pending','seed','ok','blocked','deferred','absent','error','no_quarters')
      or (value->>'status' in ('ok','seed') and
        (coalesce(jsonb_array_length(value->'quarters'),0) not between 1 and 6
         or exists(select from jsonb_array_elements(value->'quarters') q
          where coalesce((q->>'end')::date-(q->>'start')::date,0) not between 79 and 99
          or (q->>'end')::date>current_date or jsonb_typeof(q->'metrics') is distinct from 'object'
          or q->'metrics'='{}'::jsonb)))) then
    raise exception 'Invalid Hydra Intel packet';
  end if;

  with roles as materialized (
    select company_id, coalesce(z2_v95.department(title),'unknown') dept,
      count(*)::int total, count(*) filter(where first_seen_at>=now()-interval '7 days') recent,
      max(last_seen_at) seen
    from public.jobs where is_active group by 1,2
  ), counts as (
    select company_id,sum(total)::int total,sum(recent)::int recent,max(seen) seen,
      jsonb_object_agg(dept,jsonb_build_object('active',total,'first_seen_7d',recent)) mix
    from roles group by 1
  ), sources as (
    select company_id,source_day::date dated,topic::text kind,left(fact,500) detail,url,1 priority
    from atlas18.facts where source_day<=current_date and url is not null
    union all
    select a.company_id,v.published_at::date,a.kind::text,left(v.title,250),d.canonical_url,2
    from atlas_intel.candidates a join atlas_intel.document_versions v on v.id=a.version_id
    join atlas_intel.documents d on d.id=v.document_id
    where v.published_at<=now() and v.title is not null and d.canonical_url is not null
  ), ranked as (
    select *,row_number() over(partition by company_id order by priority,dated desc,url,detail) rn
    from (select distinct on(company_id,url) * from sources order by company_id,url,priority,dated desc,detail) s
  ), events as (
    select company_id,jsonb_agg(jsonb_build_object('date',dated,'type',kind,'text',detail,'url',url,
      'source',case priority when 1 then 'fact' else 'headline' end) order by dated desc,url) items
    from ranked where rn<=5 group by 1
  ), combined as (
    select c.id,c.name,t.total,t.recent,t.seen,t.mix,b.openings baseline,e.items,
      packet->c.name sec,(registry->>c.name)::bigint issuer
    from public.companies c left join counts t on t.company_id=c.id
    left join events e on e.company_id=c.id
    left join hydra_intel.daily b on b.company_id=c.id and b.day=current_date-28
  )
  insert into hydra_intel.profiles as p
    select id,name,now(),coalesce(total,0),coalesce(recent,0),seen,coalesce(mix,'{}'),
      coalesce(total,0)-baseline,coalesce(items,'[]'),issuer,coalesce(sec->>'status','unmapped'),
      case when sec->>'status' in ('seed','ok') then now() end,
      case when sec->>'status' in ('seed','ok') then sec->'quarters' else '[]'::jsonb end
    from combined
  on conflict(company_id) do update set
    employer=excluded.employer,refreshed=excluded.refreshed,openings=excluded.openings,
    first_seen_7d=excluded.first_seen_7d,last_seen=excluded.last_seen,departments=excluded.departments,
    change_28d=excluded.change_28d,evidence=excluded.evidence,cik=excluded.cik,sec_status=excluded.sec_status,
    financials_updated=case when excluded.cik=p.cik and excluded.financials_updated is null
      then p.financials_updated else excluded.financials_updated end,
    quarters=case when excluded.cik=p.cik and excluded.financials_updated is null
      then p.quarters else excluded.quarters end;
  get diagnostics n = row_count;
  if n=0 then raise exception 'Empty roster'; end if;
  delete from hydra_intel.profiles where refreshed<>now();
  insert into hydra_intel.daily select current_date,company_id,openings,departments from hydra_intel.profiles
    on conflict(day,company_id) do update set openings=excluded.openings,departments=excluded.departments;
  delete from hydra_intel.daily where day<current_date-89;
  return (select jsonb_build_object('employers',n,'openings',sum(openings),
    'with_events',count(*) filter(where evidence<>'[]'),
    'with_financials',count(*) filter(where quarters<>'[]'),
    'with_baseline',count(change_28d)) from hydra_intel.profiles);
end $$;
revoke all on function public.hydra_intel_refresh_v2(jsonb) from public, anon, authenticated;
grant execute on function public.hydra_intel_refresh_v2(jsonb) to service_role;
