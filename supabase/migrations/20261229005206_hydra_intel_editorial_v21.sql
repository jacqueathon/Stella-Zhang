-- Isolated research sink. There is deliberately no public read or publish route.
set lock_timeout='750ms';
create table hydra_intel.packets_v21 (
  company_id uuid primary key,
  employer text not null,
  snapshot timestamptz not null,
  assembled timestamptz not null default now(),
  openings int not null,
  departments jsonb not null,
  sec_status text not null,
  financial_period date,
  events jsonb not null,
  review_leads jsonb not null,
  duplicates int not null,
  pilot_draft jsonb,
  check (pilot_draft is null or pilot_draft->>'state'='private_draft')
);
alter table hydra_intel.packets_v21 enable row level security;
revoke all on hydra_intel.packets_v21 from public, anon, authenticated;

-- Small, deterministic sample per source, reserving space for potential adverse
-- reports beyond the first page. All headlines require independent verification.
create view hydra_intel.sources_v21 with (security_invoker=true) as
with roster as materialized (
  select * from hydra_intel.profiles order by company_id
), raw as (
  select f.company_id, 'fact' as source, f.source_day::date as day,
         f.fact as detail,f.url,f.topic::text as topic,f.scope::text as scope
  from atlas18.facts f join roster p using (company_id)
  union all
  select a.company_id, a.kind::text, v.published_at::date, left(v.title,350), d.canonical_url, null, null
  from atlas_intel.candidates a join roster p using (company_id)
  join atlas_intel.document_versions v on v.id=a.version_id
  join atlas_intel.documents d on d.id=v.document_id
  where a.kind in ('news','press_release','filing')
  union all
  select a.company_id,'article',a.published::date,left(a.title,350),a.url,null,null
  from atlas_articles.sources a join roster p using (company_id)
), numbered as (
  select *,row_number() over(partition by company_id,source
    order by day desc nulls last,url,detail,topic,scope) rn,
    row_number() over(partition by company_id,source,
      detail ~* '(layoffs?|job cuts?|shutdown|lawsuit|restructur|recall|bankrupt|resign|closure)'
      order by day desc nulls last,url,detail,topic,scope) signal_rank
  from raw where length(detail) between 1 and 600 and length(url) between 1 and 1200
), sources as (
  select company_id, jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'source',source,'date',day,'text',detail,'url',url,'topic',topic,'scope',scope))
    order by source,rn) candidates
  from numbered where rn<=case source when 'fact' then 20 when 'news' then 10 else 4 end
    or (signal_rank<=3 and detail ~* '(layoffs?|job cuts?|shutdown|lawsuit|restructur|recall|bankrupt|resign|closure)')
  group by company_id
)
select jsonb_build_object('id',p.company_id,'employer',p.employer,'snapshot',p.refreshed,
  'openings',p.openings,'departments',p.departments,'sec_status',p.sec_status,
  'financial_period',p.quarters->0->>'end','candidates',coalesce(s.candidates,'[]'::jsonb)) as item
from roster p left join sources s using (company_id) order by p.company_id;

create function public.hydra_editorial_input_v21()
returns setof jsonb language sql stable security definer set search_path='' set timezone='UTC' as $$
  select item || jsonb_build_object('revision',md5(item::text))
  from hydra_intel.sources_v21 order by item->>'id'
$$;

-- The Python worker submits classifications and source indices. Reattach
-- original text, dates, URLs and employment figures on the database side.
create function public.hydra_editorial_save_v21(batch jsonb)
returns jsonb language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare
  src jsonb; rec jsonb; mark jsonb; fact jsonb; seen int[]; i integer;
  events jsonb; leads jsonb; draft jsonb; n int:=0; pilots int:=0; with_facts int:=0;
  pilot_names constant text[]:=array['Rocket Lab','True Anomaly','Anduril Industries','SpaceX',
    'Reddit','Figma','DoorDash','Scale AI','Hadrian','Action Property Management'];
begin
  perform set_config('lock_timeout','750ms',true);
  if not pg_try_advisory_xact_lock(284502196) then raise exception 'V2.1 already running'; end if;
  if (select sum(pg_database_size(datname)) from pg_database)>=380*1024*1024 then
    raise exception 'Storage guard';
  end if;
  if batch is null or jsonb_typeof(batch)<>'object' or octet_length(batch::text)>1200000 then
    raise exception 'Invalid editorial batch';
  end if;
  for src in select * from public.hydra_editorial_input_v21() loop
    rec:=batch->(src->>'id');
    if rec->>'revision' is distinct from src->>'revision'
      or (src->>'snapshot')::timestamptz < now()-interval '36 hours'
      or jsonb_typeof(rec->'marks') is distinct from 'array'
      or coalesce((rec->>'duplicates')::int,-1)<0
      or jsonb_array_length(rec->'marks')+(rec->>'duplicates')::int<>jsonb_array_length(src->'candidates') then
      raise exception 'Stale or incomplete editorial input';
    end if;
    events:='[]'; leads:='[]'; seen:='{}';
    for mark in select value from jsonb_array_elements(rec->'marks') loop
      i:=(mark->>0)::integer;
      fact:=src->'candidates'->i;
      if i is null or i<0 or i=any(seen) or fact is null or jsonb_array_length(mark)<>4
        or coalesce(mark->>1,'') not in ('financial','investment','workforce','commercial','expansion',
        'technology','leadership','legal','strategy','partnership','operations','reputation','other')
        or coalesce(mark->>2,'') not in ('positive','adverse','neutral','mixed','unclear') then
        raise exception 'Invalid source classification';
      end if;
      seen:=array_append(seen,i);
      fact:=fact || jsonb_build_object('topic',mark->>1,'direction',mark->>2);
      if mark->>3 is null then
        if fact->>'source' is distinct from 'fact' or coalesce(fact->>'url','') !~ '^https://'
          or coalesce((fact->>'date')::date,current_date+1) not between current_date-730 and current_date
          or jsonb_array_length(events)>=6 then raise exception 'Unverified event'; end if;
        events:=events||jsonb_build_array(fact);
      else
        leads:=leads||jsonb_build_array(fact||jsonb_build_object('reason',mark->>3));
      end if;
    end loop;
    draft:=nullif(rec->'draft','null'::jsonb);
    if src->>'employer'=any(pilot_names) then
      if draft->>'state' is distinct from 'private_draft' or coalesce(length(draft->>'summary'),0) not between 1 and 1200
        or length(draft::text)>4500 or (events='[]' and draft->>'hypothesis' is not null)
        then raise exception 'Invalid pilot draft'; end if;
      pilots:=pilots+1;
    elsif draft is not null then raise exception 'Non-pilot draft'; end if;
    insert into hydra_intel.packets_v21
    values ((src->>'id')::uuid,src->>'employer',(src->>'snapshot')::timestamptz,now(),
      (src->>'openings')::int,src->'departments',src->>'sec_status',(src->>'financial_period')::date,
      events,leads,(rec->>'duplicates')::int,draft)
    on conflict(company_id) do update set employer=excluded.employer,snapshot=excluded.snapshot,
      assembled=excluded.assembled,openings=excluded.openings,departments=excluded.departments,
      sec_status=excluded.sec_status,financial_period=excluded.financial_period,events=excluded.events,
      review_leads=excluded.review_leads,duplicates=excluded.duplicates,pilot_draft=excluded.pilot_draft;
    n:=n+1;
    if events<>'[]' then with_facts:=with_facts+1; end if;
  end loop;
  if n=0 or n<>(select count(*) from jsonb_object_keys(batch)) or pilots<>10
    or n<>(select count(*) from public.companies)
    or exists(select 1 from public.companies c where not batch ? c.id::text)
    then raise exception 'Roster changed'; end if;
  delete from hydra_intel.packets_v21 where not batch ? company_id::text;
  return jsonb_build_object('employers',n,'pilots',pilots,'with_facts',with_facts);
end $$;
revoke all on hydra_intel.sources_v21 from public,anon,authenticated;
revoke all on function public.hydra_editorial_input_v21(),public.hydra_editorial_save_v21(jsonb) from public,anon,authenticated;
grant execute on function public.hydra_editorial_input_v21(),public.hydra_editorial_save_v21(jsonb) to service_role;
