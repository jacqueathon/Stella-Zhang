set lock_timeout='750ms';
create table hydra_intel.financial_v22 (
  company_id uuid primary key,
  employer text not null,
  snapshot timestamptz not null,
  report jsonb not null,
  context_leads jsonb not null,
  ir_checked timestamptz,
  ir_documents jsonb not null,
  ir_review jsonb not null,
  check (jsonb_array_length(report->'quarters')<=8)
);
alter table hydra_intel.financial_v22 enable row level security;
revoke all on hydra_intel.financial_v22 from public,anon,authenticated;

create function public.hydra_financial_input_v22()
returns setof jsonb language sql stable security definer set search_path='' set timezone='UTC' as $$
 select to_jsonb(r) from (
select c.id, c.name,c.website,p.cik,p.sec_status,p.quarters,
coalesce((select jsonb_agg(t) from (select s.period,split_part(s.dimension,'/',1) accn,s.facts from hs_market.observations s where s.provider='sec' and s.entity=c.name and (s.facts->>'cik')::bigint=p.cik and s.period>=current_date-1100 order by s.period desc,s.dimension limit 140) t),'[]') as cache,
coalesce((select jsonb_agg(t) from (select distinct f.source_day as day,f.topic,f.url,left(f.fact,340) detail from atlas18.facts f where f.company_id=c.id and f.source_day between current_date-730 and current_date and f.topic in ('earnings','results','financing','expansion','restructuring','strategy','capital','footprint') and f.url like 'https://%' order by 1 desc,3 limit 4) t),'[]') as leads
from public.companies c left join hydra_intel.profiles p on p.company_id=c.id order by c.id
 ) r
$$;

create function public.hydra_financial_save_v22(batch jsonb)
returns jsonb language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare
  expected constant jsonb := $cfg${"DoorDash":["https://www.doordash.com",1792789],"Experian":["https://www.experian.com",null],"FIGS":["https://www.wearfigs.com",1846576],"Figma":["https://www.figma.com",1579878],"Match Group":["https://mtch.com",891103],"MediaAlpha":["https://www.mediaalpha.com",1818383],"Reddit":["https://www.reddit.com",1713445],"Reformation":["https://www.thereformation.com",1787117],"Rexford Industrial":["https://www.rexfordindustrial.com",1571283],"Rocket Lab":["https://www.rocketlabcorp.com",1819994],"Roku":["https://www.roku.com",1428439],"SpaceX":["https://www.spacex.com",1181412],"The Trade Desk":["https://www.thetradedesk.com",1671933],"Veeva Systems":["https://www.veeva.com",1393052],"Viant Technology":["https://www.viantinc.com",1828791],"ZipRecruiter":["https://www.ziprecruiter.com",1617553]}$cfg$;
  row_data jsonb; packet jsonb; company text; q jsonb; m jsonb; s jsonb;
  previous_start date; n int:=0; matched int:=0; refs int;
begin
  perform set_config('lock_timeout','750ms',true);
  if not pg_try_advisory_xact_lock(284502296) then raise exception 'Financial update in progress'; end if;
  if (select sum(pg_database_size(datname)) from pg_database)>=380*1024*1024 then
    raise exception 'Financial storage guard'; end if;
  if batch is null or jsonb_typeof(batch)<>'object' or octet_length(batch::text)>1600000 then
    raise exception 'Invalid batch'; end if;
  for row_data in select * from public.hydra_financial_input_v22() loop
    company:=row_data->>'name'; packet:=batch->(row_data->>'id');
    if packet->>'name' is distinct from company or packet->'website' is distinct from row_data->'website'
       or jsonb_typeof(packet->'quarters') is distinct from 'array'
       or jsonb_typeof(packet->'sources') is distinct from 'array'
       or coalesce(packet->>'scope','') not in ('issuer','ir_only','separate_entity','unverified')
       or coalesce((packet->>'consecutive')::int,-1) not between 0 and jsonb_array_length(packet->'quarters')
       or octet_length(packet::text)>128000 then raise exception 'Incomplete roster or invalid packet'; end if;
    if packet->>'scope' in ('issuer','ir_only') then
      if not (expected ? company) or expected->company is distinct from jsonb_build_array(row_data->'website',packet->'cik')
        or (row_data->>'cik' is not null and row_data->>'cik' is distinct from packet->>'cik')
        or (packet->>'scope'='issuer')<>(packet->>'cik' is not null) then
        raise exception 'Invalid reporting identity'; end if;
    elsif packet ? 'cik' or packet ? 'documents' or packet ? 'review_only' then
      raise exception 'Indirect disclosure'; end if;
    if packet->>'scope'<>'issuer' and (packet->'quarters'<>'[]' or packet->'sources'<>'[]') then
      raise exception 'Unverified financial attribution'; end if;
    refs:=jsonb_array_length(packet->'sources');
    if exists(select from jsonb_array_elements(packet->'sources') x where coalesce(x->>'url','') !~ '^https://'
       or coalesce((x->>'filed')::date,current_date+1)>current_date) then raise exception 'Unusable source'; end if;
    previous_start:=null;
    for q in select value from jsonb_array_elements(packet->'quarters') loop
      if coalesce((q->>'end')::date-(q->>'start')::date,0) not between 79 and 99
         or (q->>'end')::date>current_date or (q->>'end')::date>=previous_start
         or jsonb_typeof(q->'metrics') is distinct from 'object' or q->'metrics'='{}' then
        raise exception 'Invalid period'; end if;
      previous_start:=(q->>'start')::date;
      for m in select value from jsonb_each(q->'metrics') loop
        if jsonb_typeof(m->'value') is distinct from 'number'
           or coalesce(m->>'unit','') not in ('USD','people')
           or coalesce(m->>'method','') not in ('reported','derived')
           or coalesce(jsonb_array_length(m->'sources'),0) not between 1 and 4
           or (m->>'method'='reported')<>(jsonb_array_length(m->'sources')=1)
           then raise exception 'Invalid measurement'; end if;
        for s in select value from jsonb_array_elements(m->'sources') loop
          if coalesce((s->>'ref')::int,-1) not between 0 and refs-1 or coalesce(s->>'tag','')=''
          then raise exception 'Missing source reference'; end if;
        end loop;
      end loop;
    end loop;
    insert into hydra_intel.financial_v22 as old
      values((row_data->>'id')::uuid,company,now(),packet-'documents'-'review_only',row_data->'leads',
       case when packet ? 'documents' then now() end,coalesce(packet->'documents','[]'),coalesce(packet->'review_only','[]'))
    on conflict(company_id) do update set employer=excluded.employer,snapshot=excluded.snapshot,
      report=excluded.report,context_leads=excluded.context_leads,
      ir_checked=case when excluded.ir_checked is null and old.report->>'url'=excluded.report->>'url'
                      then old.ir_checked else excluded.ir_checked end,
      ir_documents=case when excluded.ir_checked is null and old.report->>'url'=excluded.report->>'url'
                      then old.ir_documents else excluded.ir_documents end,
      ir_review=case when excluded.ir_checked is null and old.report->>'url'=excluded.report->>'url'
                      then old.ir_review else excluded.ir_review end;
    n:=n+1;
    if packet->'quarters'<>'[]' then matched:=matched+1; end if;
  end loop;
  if n=0 or n<>(select count(*) from jsonb_object_keys(batch)) or matched=0 then
    raise exception 'Incomplete financial snapshot'; end if;
  delete from hydra_intel.financial_v22 where not batch ? company_id::text;
  return jsonb_build_object('employers',n,'with_quarters',matched);
end $$;
revoke all on function public.hydra_financial_input_v22(),public.hydra_financial_save_v22(jsonb) from public,anon,authenticated;
grant execute on function public.hydra_financial_input_v22(),public.hydra_financial_save_v22(jsonb) to service_role;
