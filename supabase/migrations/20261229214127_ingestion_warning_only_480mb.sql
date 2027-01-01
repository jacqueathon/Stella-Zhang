-- Change only the storage predicates in installed collectors. Preserve function
-- owners, ACLs, security mode, payload validation, pause switches and rate limits.
set local lock_timeout='1s';
do $migration$
declare
  rule record;
  target regprocedure;
  before_sql text;
  after_sql text;
begin
  for rule in select * from (values
    ('public.hydra_intel_refresh_v2(jsonb)', $old$  if (select sum(pg_database_size(datname)) from pg_database) >= 380*1024*1024 then
    raise exception 'Hydra Intel storage guard';
  end if;
$old$, ''),
    ('public.atlas12_review(jsonb)', $old$ if pg_total_relation_size('atlas12.evidence')+pg_total_relation_size('atlas12.runs')>4194304 then
  raise exception 'Storage cap. Run rolled back'; end if;
$old$, ''),
    ('public.hydra_timeline_save_v23(jsonb)', $old$  if (select sum(pg_database_size(datname)) from pg_database)>=380*1024*1024 then
    raise exception 'Timeline storage guard'; end if;
$old$, ''),
    ('public.atlas11_activity(jsonb)', $old$  or
 pg_total_relation_size('atlas11.leads')+pg_total_relation_size('atlas11.runs')>=8388608
$old$, ''),
    ('public.atlas11_activity(jsonb)', $old$ if pg_total_relation_size('atlas11.leads')+pg_total_relation_size('atlas11.runs')>8388608 then
  raise exception 'Storage cap, run rolled back'; end if;
$old$, ''),
    ('public.hydra_editorial_save_v21(jsonb)', $old$  if (select sum(pg_database_size(datname)) from pg_database)>=380*1024*1024 then
    raise exception 'Storage guard';
  end if;
$old$, ''),
    ('public.hydra_financial_save_v22(jsonb)', $old$  if (select sum(pg_database_size(datname)) from pg_database)>=380*1024*1024 then
    raise exception 'Financial storage guard'; end if;
$old$, ''),
    ('z13_private.publish_one(jsonb)', $old$ or (select sum(pg_database_size(datname)) from pg_database)>=400*1048576$old$, ''),
    ('hs_vault.save()', $old$ if pg_database_size(current_database())>340000000 then raise exception 'Archive space guard. Review storage before continuing.'; end if;$old$, ''),
    ('hs_vault.gather()', $old$ if pg_database_size(current_database())>340000000 then raise exception 'Review archive space'; end if;$old$, ''),
    ('hs_vault.tick()', $old$pg_database_size(current_database())>335000000 or $old$, ''),
    ('public.hs_forecast_console()', $old$pg_database_size(current_database())>360000000$old$, 'false'),
    ('public.hs_market_append_v1(text, jsonb)', $old$ if pg_database_size(current_database()) >= 325000000 then
   raise exception 'Storage guard paused market imports';
 end if;$old$, ''),
    ('hs_forward.capture()', $old$pg_database_size(current_database())>=325000000$old$, 'false'),
    ('public.hs_recovery_plan_v1()', $old$pg_database_size(current_database())<325000000$old$, 'true'),
    ('public.hs_recovery_status_v1()', $old$pg_database_size(current_database())<325000000$old$, 'true'),
    ('public.hs_recovery_append_v1(jsonb)', $old$ or
 pg_database_size(current_database())>=325000000$old$, ''),
    ('hs_supplement.ingest(jsonb)', $old$ if pg_database_size(current_database())>=325000000 then raise exception 'Review capacity'; end if;$old$, '')
  ) as rules(signature, fragment, replacement) loop
    target := to_regprocedure(rule.signature);
    if target is null then continue; end if;
    before_sql := pg_get_functiondef(target);
    after_sql := replace(before_sql,rule.fragment,rule.replacement);
    if after_sql <> before_sql then execute after_sql; end if;
  end loop;
  if exists (
    select from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname||'.'||p.proname in ('public.hydra_intel_refresh_v2','public.atlas12_review','public.hydra_timeline_save_v23','public.atlas11_activity','public.hydra_editorial_save_v21','public.hydra_financial_save_v22','z13_private.publish_one','hs_vault.save','hs_vault.gather','hs_vault.tick','public.hs_forecast_console','public.hs_market_append_v1','hs_forward.capture','public.hs_recovery_plan_v1','public.hs_recovery_status_v1','public.hs_recovery_append_v1','hs_supplement.ingest')
    and (p.prosrc ~ 'pg_database_size' or (p.proname in ('atlas11_activity','atlas12_review') and p.prosrc ~ 'pg_total_relation_size'))
  ) then raise exception 'Unexpected storage check, review definition'; end if;
end $migration$;

-- Capacity monitoring is an optional private installation.
do $monitor$
begin
  -- Never overwrite the later Pro meter if this historic step is replayed.
  if to_regnamespace('hs_capacity') is not null
     and to_regprocedure('hs_capacity.usage_v2()') is null then
    execute $ddl$
create or replace function hs_capacity.band(b bigint) returns integer language sql immutable strict
set search_path='' as $$
 select case when b>=480000000 then 96 else 0 end
$$;
    $ddl$;
    execute $ddl$
create or replace function hs_capacity.sample() returns void language plpgsql security invoker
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
    and checked>t-interval '26 hours' order by checked desc limit 1),l,l=96);
   if l=96 and coalesce(old.level,0)<>96 then
     insert into hs_capacity.alerts(day,alert)
     values(d,format('480 MB upgrade reminder. Database total %s MB. Check Supabase Pro.',round(b/1000000.0,2)));
   end if;
 end if;
 -- Delivery is opt-in. Never consult another application's credential.
 if exists(select from hs_capacity.alerts where request_id is null and day>=d-1 and alert like '480 MB upgrade reminder.%') then
  select decrypted_secret into hook from vault.decrypted_secrets where name='hs_capacity_discord_v1';
  if hook ~ '^https://discord[.]com/api/webhooks/[0-9]+/[a-zA-Z0-9_-]+$' then
   for item in select * from hs_capacity.alerts where request_id is null and day>=d-1 and alert like '480 MB upgrade reminder.%' order by day limit 3 loop
    update hs_capacity.alerts set request_id=net.http_post(url:=hook,
      body:=jsonb_build_object('content',format('HydraStack capacity (%s UTC) | %s',item.day,item.alert),
      'allowed_mentions',jsonb_build_object('parse','[]'::jsonb))),queued_at=clock_timestamp()
      where day=item.day and alert=item.alert;
   end loop;
  end if;
 end if;
end $$;
    $ddl$;
    revoke all on function hs_capacity.band(bigint), hs_capacity.sample() from public,anon,authenticated,service_role;
  end if;
end $monitor$;
