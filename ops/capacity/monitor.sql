-- Isolated capacity history. No changes to collectors or their thresholds.
set local lock_timeout='300ms';
create schema hs_capacity;
revoke all on schema hs_capacity from public,anon,authenticated,service_role;
create table hs_capacity.daily(
 day date primary key, sampled timestamptz not null, app_bytes bigint not null,
 cluster_bytes bigint not null, daily_change bigint, level int not null,
 guard_near boolean not null
);
create table hs_capacity.alerts(
 day date, alert text, request_id bigint, queued_at timestamptz,
 primary key(day,alert)
);
revoke all on all tables in schema hs_capacity from public,anon,authenticated,service_role;
create function hs_capacity.band(b bigint) returns integer language sql immutable strict
set search_path='' as $$
 select case when b>=450*1048576 then 90 when b>=400*1048576 then 80
             when b>=350*1048576 then 70 else 0 end
$$;
create function hs_capacity.sample() returns void language plpgsql security invoker
set search_path='' as $$
declare
 t timestamptz:=clock_timestamp();
 d date:=(t at time zone 'UTC')::date;
 a bigint:=pg_database_size(current_database());
 b bigint:=(select sum(pg_database_size(datname)) from pg_database);
 l int:=hs_capacity.band(b);
 old hs_capacity.daily;
 hook text;
 item record;
begin
 if not pg_try_advisory_xact_lock(431907,128) then return; end if;
 select * into old from hs_capacity.daily order by day desc limit 1;
 if old.day is distinct from d then
   insert into hs_capacity.daily values(d,t,a,b,a-(select (summary->>'db_bytes')::bigint
    from hs_guard.health where checked<=t-interval '24 hours'
    and checked>t-interval '26 hours' order by checked desc limit 1),l,a>=320000000);
   if l>coalesce(old.level,0) then
     insert into hs_capacity.alerts(day,alert) values(d,format('Cluster usage reached %s%% of 500 MiB',l));
   end if;
   if a>=320000000 and (not coalesce(old.guard_near,false) or
     (a>=325000000 and old.app_bytes<325000000)) then
     insert into hs_capacity.alerts(day,alert) values(d,format('Collector guard at 325 MB. Measured %s MB',round(a/1000000.0,2)));
   end if;
 end if;
 -- Delivery is opt-in. Never consult another application's credential.
 if exists(select from hs_capacity.alerts where request_id is null and day>=d-1) then
  select decrypted_secret into hook from vault.decrypted_secrets where name='hs_capacity_discord_v1';
  if hook ~ '^https://discord[.]com/api/webhooks/[0-9]+/[a-zA-Z0-9_-]+$' then
   for item in select * from hs_capacity.alerts where request_id is null and day>=d-1 order by day limit 3 loop
    update hs_capacity.alerts set request_id=net.http_post(url:=hook,
      body:=jsonb_build_object('content',format('HydraStack capacity (%s UTC) | %s',item.day,item.alert),
      'allowed_mentions',jsonb_build_object('parse','[]'::jsonb))),queued_at=clock_timestamp()
      where day=item.day and alert=item.alert;
   end loop;
  end if;
 end if;
end $$;
revoke all on all functions in schema hs_capacity from public,anon,authenticated,service_role;
select hs_capacity.sample();
select cron.schedule('hs-capacity-daily-v1','57 5 * * *','select hs_capacity.sample()');
