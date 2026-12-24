-- Additive, isolated trial telemetry. No authorisation changes.
create table network_pilot.reports_v22(
 ticket uuid primary key, key text not null, personal boolean not null,
 claim integer not null check(claim between 1 and 3),
 recorded timestamptz not null default now(),
 assignment text not null check(assignment ~ '^NET-[0-9]{8}-[0-9]{2}$'),
 model_digest text not null check(model_digest ~ '^[a-f0-9]{12,64}$'),
 reviewer text not null check(reviewer in ('rules','rules_plus_model')),
 outcome text not null check(outcome in ('submit','fail')),
 tries int not null check(tries between 1 and 3),
 elapsed_ms int not null check(elapsed_ms between 0 and 720000),
 reasons text[] not null check(cardinality(reasons)<=3 and reasons <@ array['generator','evidence','assumption','restriction','skill','follow','topic','review','runtime']),
 foreign key(key,personal) references network_pilot.trials(key,personal) on delete cascade,
 unique(key,personal,claim)
);
alter table network_pilot.reports_v22 enable row level security;
revoke all on network_pilot.reports_v22 from public,anon,authenticated;
create function network_pilot.record_v22(p_token text,p_action text,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare job network_pilot.trials; reply jsonb; m jsonb:=p_payload->'metrics';
begin
 if (network_pilot.work(p_token,'status','{}')->>'state') is distinct from 'paired' then
   return '{"state":"locked"}';
 end if;
 if p_action is null or p_action not in ('submit','fail') or jsonb_typeof(m) is distinct from 'object'
 or length(p_payload::text)>6000 or jsonb_typeof(m->'reasons') is distinct from 'array'
 then raise exception 'Invalid report'; end if;
 select * into strict job from network_pilot.trials where ticket=(p_payload->>'ticket')::uuid and lease>now() for update;
 reply:=network_pilot.work(p_token,p_action,p_payload-'metrics');
 if reply->>'state' is distinct from 'recorded' then raise exception 'Not recorded'; end if;
 insert into network_pilot.reports_v22(ticket,key,personal,claim,assignment,model_digest,reviewer,outcome,tries,elapsed_ms,reasons)
 values(job.ticket,job.key,job.personal,job.attempts,m->>'assignment',m->>'model_digest',m->>'reviewer',p_action,
 (m->>'tries')::integer,(m->>'elapsed_ms')::integer,array(select jsonb_array_elements_text(m->'reasons')));
 return reply;
end $$;
revoke all on function network_pilot.record_v22(text,text,jsonb) from public,anon,authenticated;
grant execute on function network_pilot.record_v22(text,text,jsonb) to anon;
create function public.network_report_v22(p_token text,p_action text,p_payload jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select network_pilot.record_v22(p_token,p_action,p_payload)
$$;
revoke all on function public.network_report_v22(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.network_report_v22(text,text,jsonb) to anon;
