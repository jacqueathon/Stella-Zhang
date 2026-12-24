-- Dedicated per-event opt-in. Neither shared pilot switch changes.
create table network_pilot.member_gate(
 singleton boolean primary key default true check(singleton), enabled boolean not null default false
);
insert into network_pilot.member_gate default values;
create table network_pilot.member_requests(
 account uuid references auth.users(id) on delete cascade,
 event_key text references hydra_ai_pilot.plan_events(key) on delete cascade,
 preferences jsonb not null, consent_version text not null check(consent_version='jordan-v1'),
 consented_at timestamptz not null default now(), expires_at timestamptz not null,
 ticket uuid unique, lease_until timestamptz, attempts int not null default 0,
 result jsonb, reviewed_at timestamptz,
 primary key(account,event_key)
);
alter table network_pilot.member_gate enable row level security;
alter table network_pilot.member_requests enable row level security;
revoke all on network_pilot.member_gate,network_pilot.member_requests from public,anon,authenticated;
grant usage on schema network_pilot to authenticated;

create function network_pilot.member_plan(p_action text,p_payload jsonb,p_owner uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); k text:=p_payload->>'key'; ev jsonb; until_at timestamptz;
 job network_pilot.member_requests; available boolean;
 cats text[]:=array['data','marketing','finance','healthcare','technology','cybersecurity','entrepreneurship','policy','strategy','law','media','careers'];
begin
 if u is null or u is distinct from p_owner then raise exception 'Account changed'; end if;
 if p_action is null or p_action not in ('read','request','delete') then raise exception 'Invalid action'; end if;
 delete from network_pilot.member_requests where account=u and event_key=k and (p_action='delete' or expires_at<=now());
 select event, ((ends+1)::timestamp at time zone 'America/Los_Angeles') into ev,until_at
 from hydra_ai_pilot.plan_events where key=k;
 select exists(select from network_pilot.member_gate g, network_pilot.device d where g.enabled
   and d.name='jordan' and d.enabled and d.expires>now()) and ev is not null and until_at>now() into available;
 if p_action='request' then
   if not available then return '{"state":"off"}'; end if;
   if (jsonb_typeof(p_payload)='object' and p_payload->>'consent'='jordan-v1'
     and p_payload->>'focus'=any(cats) and p_payload->>'skill'=any(array_append(cats,'general'))
     and jsonb_typeof(p_payload->'speaker')='number' and p_payload->>'speaker' ~ '^(-1|[0-9]{1,3})$'
     and (p_payload->>'speaker')::int < jsonb_array_length(ev->'speakers')
     and p_payload-array['key','consent','focus','skill','speaker']='{}'::jsonb) is not true
   then raise exception 'Invalid consent or selection'; end if;
   insert into network_pilot.member_requests(account,event_key,preferences,consent_version,expires_at)
    values(u,k,p_payload-array['key','consent'],'jordan-v1',least(until_at,now()+interval '30 days')) on conflict do nothing;
 end if;
 select * into job from network_pilot.member_requests where account=u and event_key=k and expires_at>now();
 if not found and not available then return '{"state":"off"}'; end if;
 return jsonb_build_object('context',job.preferences,'personal',job.result-'evidence',
   'state',case when job.account is null then 'available' when job.result is not null then 'ready'
   when not available or (job.attempts>=3 and coalesce(job.lease_until,now())<=now()) then 'held' else 'pending' end);
end $$;
revoke all on function network_pilot.member_plan(text,jsonb,uuid) from public,anon,authenticated;
grant execute on function network_pilot.member_plan(text,jsonb,uuid) to authenticated;
create function public.member_network_plan(p_action text,p_payload jsonb,p_owner uuid)
returns jsonb language sql security invoker set search_path='' as $$
 select network_pilot.member_plan(p_action,p_payload,p_owner)
$$;
revoke all on function public.member_network_plan(text,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.member_network_plan(text,jsonb,uuid) to authenticated;

create function network_pilot.member_work(p_token text,p_action text,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare job network_pilot.member_requests; ev jsonb; draft jsonb; fields text[]:=array['note','question','intro','prep','follow','evidence'];
begin
 if (network_pilot.work(p_token,'status','{}')->>'state') is distinct from 'paired'
   or not exists(select from network_pilot.member_gate where enabled for share)
 then return '{"state":"locked"}'; end if;
 if p_action='status' then return '{"state":"paired"}'; end if;
 if p_action='claim' then
   if exists(select from network_pilot.member_requests where lease_until>now() and expires_at>now()) then return '{"state":"busy"}'; end if;
   select * into job from network_pilot.member_requests where result is null and expires_at>now()
     and attempts<3 and consent_version='jordan-v1' and coalesce(lease_until,now())<=now()
     order by attempts,consented_at limit 1 for update skip locked;
   if not found then return '{"state":"idle"}'; end if;
   update network_pilot.member_requests set ticket=gen_random_uuid(),attempts=attempts+1,
     lease_until=least(expires_at,now()+interval '12 minutes')
     where account=job.account and event_key=job.event_key returning * into job;
   select event into ev from hydra_ai_pilot.plan_events where key=job.event_key;
   return jsonb_build_object('event',ev,'context',job.preferences,'ticket',job.ticket);
 end if;
 select * into job from network_pilot.member_requests where ticket=(p_payload->>'ticket')::uuid
   and lease_until>now() and expires_at>now() and result is null for update;
 if not found then return '{"state":"cancelled"}'; end if;
 if p_action='submit' then
   select event into ev from hydra_ai_pilot.plan_events where key=job.event_key;
   draft=p_payload->'result';
   if p_payload->'reviewed' is distinct from 'true'::jsonb or jsonb_typeof(draft) is distinct from 'object'
     or not (draft ?& fields) or draft-fields<>'{}'::jsonb
     or exists(select from jsonb_each(draft) j where jsonb_typeof(j.value)<>'string'
       or length(trim(draft->>j.key))<4 or length(draft->>j.key)>135 or draft->>j.key ~* '[<>@]|https?://')
     or right(draft->>'question',1)<>'?' or not exists(select from jsonb_array_elements_text(
     coalesce(ev->'sessions','[]'::jsonb)||jsonb_build_array(ev->>'title',ev->>'description')) s where position((draft->>'evidence') in s)>0)
   then raise exception 'Invalid reviewed plan'; end if;
 elsif p_action is distinct from 'fail' then raise exception 'Invalid action'; end if;
 update network_pilot.member_requests set result=draft,reviewed_at=case when draft is not null then now() end,
   ticket=null,lease_until=null where ticket=job.ticket;
 return '{"state":"recorded"}';
end $$;
revoke all on function network_pilot.member_work(text,text,jsonb) from public,anon,authenticated;
grant execute on function network_pilot.member_work(text,text,jsonb) to anon;
create function public.member_network_work(p_token text,p_action text,p_payload jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select network_pilot.member_work(p_token,p_action,p_payload)
$$;
revoke all on function public.member_network_work(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.member_network_work(text,text,jsonb) to anon;
select cron.schedule('network_member_expiry_v1','17 * * * *','delete from network_pilot.member_requests where expires_at<=now()');
