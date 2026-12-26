-- Operators only. Aggregate counts and public measures, never bodies or worker data.
create function public.hs_backtest_inputs_v1() returns jsonb language plpgsql stable
security definer set search_path='' set jit=off as $$
declare cutoff date:=date_trunc('quarter',now() at time zone 'America/Los_Angeles')::date;
begin
 if not exists(select from hs_ops_monitor.readers where user_id=auth.uid()) then
   raise exception 'Restricted' using errcode='42501';
 end if;
 return (
 with raw as (
  select employer,date_trunc('quarter',reported::timestamp)::date q,captured,
    case when source in ('github/jobright','github/professional/jobright') then 'jobright/'||native
         when source in ('github/simplify','github/New-Grad-Positions','github/Summer2026-Internships') then 'simplify/'||native
         when url like 'https://%' then regexp_replace(split_part(split_part(url,'?',1),'#',1),'^https://job-boards[.]greenhouse[.]io/','https://boards.greenhouse.io/')
         else source||'/'||native end ad,
    case
     when location ~* '^(Irvine|Costa Mesa|Santa Ana|Huntington Beach|Anaheim|Newport Beach|Tustin|Orange|Fullerton|Brea|Aliso Viejo|Lake Forest|Cypress|Fountain Valley), (CA|California)(, United States)?$' then '06059'
     when location ~* '^(Los Angeles|Long Beach|Hawthorne|El Segundo|Torrance|Santa Monica|Pasadena|Culver City|Burbank|Glendale|Carson|Inglewood|Redondo Beach|Manhattan Beach), (CA|California)(, United States)?$' then '06037'
    end county
  from hs_vault.history where reported>=date '2022-01-01' and reported<cutoff
 ), dedup as (
   select distinct on (employer,ad) employer,q,county,captured from raw where ad is not null
   order by employer,ad,captured,q,county
 ), jobs as (
   select employer,q,county,count(*) n,
    count(*) filter(where captured < ((q+interval '3 months') at time zone 'America/Los_Angeles')) timely
   from dedup group by 1,2,3
 ), events as (
   select c.name,date_trunc('quarter',t.event_date::timestamp)::date q,
          greatest(t.known_at,t.created_at) known
   from atlas_intel.timeline t join public.companies c on c.id=t.company_id
   where t.event_date>=date '2022-01-01' and t.event_date<cutoff
 )
 select jsonb_build_object('cutoff',cutoff,
   'jobs',(select jsonb_agg(jsonb_build_array(employer,q,county,n,timely)) from jobs),
   'events',(select jsonb_agg(jsonb_build_array(name,q,known at time zone 'America/Los_Angeles')) from events),
   'market',(select jsonb_agg(jsonb_build_array(provider,entity,period,dimension,
       observed_at at time zone 'America/Los_Angeles',facts) order by revision)
     from hs_market.observations where period<cutoff and period>=date '2022-01-01'))
 );
end $$;
revoke all on function public.hs_backtest_inputs_v1() from public,anon,authenticated,service_role;
grant execute on function public.hs_backtest_inputs_v1() to authenticated;
