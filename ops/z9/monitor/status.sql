-- Single private device, latest observation only. No changes to any worker queue.
set local lock_timeout = '2s';
create schema z2_monitor;
revoke all on schema z2_monitor from public,anon,authenticated,service_role;
create table z2_monitor.device (
  singleton boolean primary key default true check (singleton),
  fingerprint text unique not null check (fingerprint ~ '^[a-f0-9]{64}$'),
  enabled boolean not null default true,
  seen_at timestamptz,
  snapshot jsonb
);
alter table z2_monitor.device enable row level security;
revoke all on z2_monitor.device from public,anon,authenticated,service_role;

create function z2_monitor.ingest(p_token text,p_status jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  fp text;
  k text;
  n integer;
begin
  if p_token is null or length(p_token)<>64 or p_token !~ '^[0-9a-f]+$' then return false; end if;
  fp:=encode(sha256(convert_to(p_token,'UTF8')),'hex');
  if not exists(select from z2_monitor.device where fingerprint=fp and enabled) then return false; end if;
  if p_status is null or jsonb_typeof(p_status)<>'object' or octet_length(p_status::text)>1200 then return false; end if;
  if not (p_status ?& array['version','state','phase','ollama','installed','loaded','vram_mib','attempts',
    'last_review','last_held','grounded','specific','useful','personal_safe','report_epoch','job_epoch']) then return false; end if;
  for k in select jsonb_object_keys(p_status) loop
    case k
      when 'version' then
        if jsonb_typeof(p_status->k)<>'string' or p_status->>k !~ '^(unknown|9[.][0-9]{1,3}[.][0-9]{1,3})$' then return false; end if;
      when 'state' then
        if coalesce(p_status->>k,'') not in ('unknown','idle','running','queued','blocked','complete','stopped') then return false; end if;
      when 'phase' then
        if coalesce(p_status->>k,'') not in ('unknown','smoke','pilot','run') then return false; end if;
      when 'ollama' then
        if jsonb_typeof(p_status->k)<>'boolean' then return false; end if;
      when 'installed','loaded','vram_mib','attempts','last_review','last_held','grounded','specific','useful','personal_safe','report_epoch','job_epoch' then
        if p_status->k='null'::jsonb then continue; end if;
        if jsonb_typeof(p_status->k)<>'number' or p_status->>k !~ '^[0-9]{1,10}$' then return false; end if;
        if k in ('job_epoch','report_epoch') then
          if (p_status->>k)::bigint>4102444800 then return false; end if;
        else
          if length(p_status->>k)>6 then return false; end if;
          n:=(p_status->>k)::integer;
          if n>(case when k in ('installed','loaded') then 7 when k='vram_mib' then 262144 else 10000 end) then return false; end if;
        end if;
      else return false;
    end case;
  end loop;
  update z2_monitor.device set seen_at=clock_timestamp(),snapshot=p_status
    where fingerprint=fp and enabled and (seen_at is null or seen_at<clock_timestamp()-interval '30 seconds');
  return found;
end $$;
revoke all on function z2_monitor.ingest(text,jsonb) from public,anon,authenticated,service_role;
grant usage on schema z2_monitor to anon;
grant execute on function z2_monitor.ingest(text,jsonb) to anon;
create function public.z2_heartbeat(p_token text,p_status jsonb)
returns boolean language sql security invoker set search_path='' as $$
  select z2_monitor.ingest(p_token,p_status)
$$;
revoke all on function public.z2_heartbeat(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.z2_heartbeat(text,jsonb) to anon;
create view z2_monitor.status with (security_invoker=true) as
  select enabled,seen_at,case when not enabled then 'disabled' when seen_at is null then 'waiting'
    when seen_at < now()-interval '7 minutes' then 'stale' else 'recent' end as freshness,
    snapshot from z2_monitor.device;
revoke all on z2_monitor.status from public,anon,authenticated,service_role;
