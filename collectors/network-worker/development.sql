-- Optional add-on for networking-ai-dev only. Never installed by app migrations.
begin;
do $$ begin
 if to_regnamespace('hydra_ai_pilot') is not null or
    (select count(*) from network_lab.inputs)<>16 or
    exists(select from network_lab.uploader where enabled)
 then raise exception 'Expected a locked development lab'; end if;
end $$;
create table network_lab.worker_policy(
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false,
 revision text check(revision ~ '^[a-f0-9]{40}$'),
 digest text check(digest ~ '^[a-f0-9]{64}$'),
 challenger text not null default 'adaptive' check(challenger in ('adaptive','topic','audience','concise')),
 check((revision is null)=(digest is null))
);
insert into network_lab.worker_policy default values;
create table network_lab.worker_events(
 id bigint generated always as identity primary key,
 observed timestamptz not null default clock_timestamp(),
 stage text not null, release text not null
);
alter table network_lab.worker_events enable row level security;
alter table network_lab.worker_policy enable row level security;
revoke all on network_lab.worker_policy,network_lab.worker_events from public,anon,authenticated;
create view network_lab.worker_health with (security_invoker=true) as
 select e.*, now()-observed > interval '35 minutes' as stale
 from network_lab.worker_events e order by id desc limit 1;
grant select on network_lab.worker_events,network_lab.worker_health to supabase_read_only_user;
create function lab_gateway.worker(secret text, stage text, release text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare policy network_lab.worker_policy;
begin
 if (lab_gateway.upload(secret,'status','{}')->>'state') is distinct from 'ready'
 then return '{"state":"locked"}'; end if;
 select * into strict policy from network_lab.worker_policy where singleton;
 if not policy.enabled then return '{"state":"paused"}'; end if;
 if stage is null or stage not in ('idle','checking','running','complete','failed','rollback','smoke_failed','incomplete','model_error')
    or release is null or release !~ '^(bundled|[0-9a-f]{64})$'
 then raise exception 'Invalid heartbeat'; end if;
 insert into network_lab.worker_events(stage,release) values(stage,release);
 delete from network_lab.worker_events where id <= (select max(id)-5000 from network_lab.worker_events);
 return jsonb_build_object('state','ready','revision',policy.revision,'digest',policy.digest,'challenger',policy.challenger);
end $$;
revoke all on function lab_gateway.worker(text,text,text) from public,anon,authenticated;
grant execute on function lab_gateway.worker(text,text,text) to anon;
create function public.lab_worker_v2(secret text,stage text,release text)
returns jsonb language sql security invoker set search_path='' as $$
 select lab_gateway.worker(secret,stage,release)
$$;
revoke all on function public.lab_worker_v2(text,text,text) from public,anon,authenticated;
grant execute on function public.lab_worker_v2(text,text,text) to anon;
commit;
