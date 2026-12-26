-- Independent append-only vintages. No triggers or dependencies on existing workers.
set local lock_timeout = '1s';
create schema hs_market;
revoke all on schema hs_market from public,anon,authenticated,service_role;
create table hs_market.observations (
  revision bigint generated always as identity primary key,
  provider text not null check(provider in ('qwi','qcew','sec','contracts')),
  entity text not null check(length(entity) between 1 and 120),
  period date not null check(period >= date '2022-01-01'),
  dimension text not null check(length(dimension) between 1 and 100),
  facts jsonb not null check(jsonb_typeof(facts)='object' and facts <> '{}' and octet_length(facts::text)<=2048),
  observed_at timestamptz not null default statement_timestamp()
);
create index market_series on hs_market.observations(provider,entity,period,dimension,revision desc);
alter table hs_market.observations enable row level security;
revoke all on hs_market.observations from public,anon,authenticated,service_role;

create view hs_market.latest as
 select distinct on (provider,entity,period,dimension) *
 from hs_market.observations order by provider,entity,period,dimension,revision desc;
revoke all on hs_market.latest from public,anon,authenticated,service_role;

create function public.hs_market_append_v1(source_name text, batch jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 if source_name is null or source_name not in ('qwi','qcew','contracts','sec')
    or batch is null or jsonb_typeof(batch)<>'array' or jsonb_array_length(batch) not between 1 and 2000 then
   raise exception 'Invalid provider or batch';
 end if;
 if not pg_try_advisory_xact_lock(828152,hashtext(source_name)) then
   raise exception 'Market import already running';
 end if;
 if pg_database_size(current_database()) >= 325000000 then
   raise exception 'Storage guard paused market imports';
 end if;
 if exists (
   select from jsonb_to_recordset(batch) b(entity text, period date, dimension text, facts jsonb)
   where period>current_date or
      (source_name<>'sec' and (period<>date_trunc('quarter',period::timestamp)::date
       or period>=date_trunc('quarter',current_date)::date)) or
      (source_name in ('qwi','qcew') and entity not in ('06037','06059')) or
      (source_name='sec' and (not facts ?& array['cik','filed','usd','duration']
        or (facts->>'filed')::date>current_date or (facts->>'filed')::date<period)) or
      (source_name='contracts' and (dimension !~ '^[A-Z0-9]{12}$'
        or not facts ?& array['positive_cents','negative_cents','net_cents','transactions'])) or
      (source_name='qwi' and not facts ?| array['hires','separations']) or
      (source_name='qcew' and not facts ?& array['jobs_end','weekly_wage_usd','establishments'])
 ) or exists (
   select from jsonb_to_recordset(batch) b(entity text,period date,dimension text)
   group by entity,period,dimension having count(*)>1
 ) then raise exception 'Invalid or duplicate market series'; end if;
 insert into hs_market.observations(provider,entity,period,dimension,facts)
 select source_name,b.entity,b.period,b.dimension,b.facts
 from jsonb_to_recordset(batch) b(entity text,period date,dimension text,facts jsonb)
 where b.facts is distinct from (
   select o.facts from hs_market.observations o where o.provider=source_name
   and o.entity=b.entity and o.period=b.period and o.dimension=b.dimension
   order by revision desc limit 1);
 get diagnostics n = row_count;
 return n;
end $$;
revoke all on function public.hs_market_append_v1(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.hs_market_append_v1(text,jsonb) to service_role;

create function public.hs_market_summary_v1() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select from hs_ops_monitor.readers where user_id=auth.uid()) then
    raise exception 'Restricted' using errcode='42501';
 end if;
 return (
   select jsonb_object_agg(provider,to_jsonb(s)-'provider') from (
     select provider,count(*) series,count(distinct entity) entities,
       min(period) earliest,max(period) latest,max(observed_at) changed
     from hs_market.latest group by provider
   ) s
 );
end $$;
revoke all on function public.hs_market_summary_v1() from public,anon,authenticated,service_role;
grant execute on function public.hs_market_summary_v1() to authenticated;
