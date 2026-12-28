-- Additive. No changes to settings, role memberships, network grants or cron.
set local lock_timeout='400ms';
create table z12_private.device(
 singleton boolean primary key default true check(singleton),
 fingerprint text not null check(fingerprint ~ '^[0-9a-f]{64}$'),
 expires_at timestamptz not null,
 enabled boolean not null default false,
 last_seen timestamptz
);
alter table z12_private.device enable row level security;
revoke all on z12_private.device from public,anon,authenticated,service_role,z12_runner;

create function z12_private.dispatch(operation text, candidate uuid, ticket uuid, draft jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 secret text:=current_setting('request.headers',true)::jsonb->>'x-z12-device';
 device z12_private.device;
 work jsonb;
begin
 if secret is null or secret !~ '^[0-9a-f]{64}$' then
   raise insufficient_privilege using message='Device authentication required';
 end if;
 select * into device from z12_private.device d
   where d.fingerprint=encode(sha256(convert_to(secret,'UTF8')),'hex')
   and d.expires_at>now() for update;
 if not found then raise insufficient_privilege using message='Device authentication required';end if;
 if operation='probe' then
   update z12_private.device as d set last_seen=now() where d.fingerprint=device.fingerprint;
   return jsonb_build_object('paired',true,'enabled',device.enabled,
     'accepting',(select accepting from z12_private.control),'expires',device.expires_at);
 end if;
 if not device.enabled then raise insufficient_privilege using message='Device paused';end if;
 if operation='claim' then
   if exists(select from z12_private.requests where state='processing' and until_at>now())
     then return null; end if;
   work:=z12_private.claim();
   if work is not null then update z12_private.device as d set last_seen=now() where d.fingerprint=device.fingerprint; end if;
   return work;
 elsif operation='submit' and candidate is not null and ticket is not null then
   return to_jsonb(z12_private.submit(candidate,ticket,draft));
 end if;
 raise insufficient_privilege using message='Unsupported device operation';
end $$;

create function public.z12_device(p_operation text,p_candidate uuid default null,
 p_ticket uuid default null,p_draft jsonb default null) returns jsonb
language plpgsql security invoker set search_path='' as $$
begin
 perform set_config('response.headers','[{"Cache-Control":"private, no-store"}]',true);
 return z12_private.dispatch(p_operation,p_candidate,p_ticket,p_draft);
end $$;
revoke all on function z12_private.dispatch(text,uuid,uuid,jsonb),public.z12_device(text,uuid,uuid,jsonb)
  from public,anon,authenticated,service_role;
grant usage on schema z12_private to anon;
grant execute on function z12_private.dispatch(text,uuid,uuid,jsonb),public.z12_device(text,uuid,uuid,jsonb)
  to anon;
