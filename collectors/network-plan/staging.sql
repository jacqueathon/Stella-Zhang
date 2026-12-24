-- Owner only. Requires distributed-ai/queue.sql. No switches enabled here.
begin;
create table hydra_ai_pilot.plan_gate(singleton boolean primary key check(singleton), enabled boolean not null default false);
insert into hydra_ai_pilot.plan_gate(singleton) values(true);
create table hydra_ai_pilot.plan_events(
 key text primary key check(key ~ '^[0-9a-f]{64}$'),
 event jsonb not null, ends date not null
);
create table hydra_ai_pilot.plans(
 id uuid primary key default gen_random_uuid(),
 key text not null references hydra_ai_pilot.plan_events on delete cascade,
 member uuid references auth.users on delete cascade, context jsonb,
 expires timestamptz, ticket uuid unique, worker uuid, lease timestamptz,
 attempts int not null default 0, result jsonb, approved boolean not null default false,
 unique nulls not distinct(key,member),
 check ((member is null) = (context is null) and (member is null) = (expires is null)),
 check (not approved or result is not null)
);
alter table hydra_ai_pilot.plan_gate enable row level security;
alter table hydra_ai_pilot.plan_events enable row level security;
alter table hydra_ai_pilot.plans enable row level security;
revoke all on hydra_ai_pilot.plan_gate,hydra_ai_pilot.plan_events,hydra_ai_pilot.plans from public,anon,authenticated;

create function public.network_plan(p_action text,p_payload jsonb,p_owner uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid();
 k text:=p_payload->>'key';
 ev jsonb;
 job hydra_ai_pilot.plans;
 shared jsonb;
 ctx jsonb;
 outp jsonb;
 fields text[]:=array['note','question','evidence'];
 categories text[]:=array['data','marketing','finance','healthcare','technology','cybersecurity','entrepreneurship','policy','strategy','law','media','careers'];
begin
 if u is null then raise exception 'Sign in required'; end if;
 if p_action in ('read','request','delete') then
   if p_owner is distinct from u then raise exception 'Account changed'; end if;
   delete from hydra_ai_pilot.plans where member=u and key=k and (p_action='delete' or expires<=now());
 end if;
 if not exists(select from hydra_ai_pilot.control c, hydra_ai_pilot.plan_gate g where c.enabled and g.enabled)
 then return '{"state":"off"}'; end if;
 if p_action in ('read','request','delete') then
   select event into ev from hydra_ai_pilot.plan_events where key=k and ends>=current_date;
   if ev is null then return '{"state":"off"}'; end if;
   select result-'evidence' into shared from hydra_ai_pilot.plans where key=k and member is null and approved;
   if p_action='request' then
     if shared is null or (jsonb_typeof(p_payload->'focus')='string' and p_payload->>'focus'=any(categories)
      and jsonb_typeof(p_payload->'skill')='string' and p_payload->>'skill'=any(array_append(categories,'general'))
      and jsonb_typeof(p_payload->'speaker')='number' and p_payload->>'speaker' ~ '^(-1|[0-9]{1,3})$'
      and (p_payload->>'speaker')::int<jsonb_array_length(ev->'speakers')
      and p_payload-array['key','focus','skill','speaker']='{}'::jsonb) is not true
     then raise exception 'Invalid selection'; end if;
     ctx=p_payload-'key';
     insert into hydra_ai_pilot.plans(key,member,context,expires) values(k,u,ctx,now()+interval '30 days') on conflict do nothing;
   end if;
   select * into job from hydra_ai_pilot.plans where key=k and member=u;
   return jsonb_build_object('shared',shared,'context',job.context,
    'personal',case when job.approved and shared is not null then job.result-'evidence' end,
    'state',case when job.id is null then 'available' when job.approved then 'ready'
      when job.attempts>=3 and job.result is null and coalesce(job.lease,now())<=now() then 'held' else 'pending' end);
 end if;
 if not exists(select from hydra_ai_pilot.nodes where owner_id=u and enabled and name='jordan' and 'event'=any(kinds))
 then raise exception 'Worker unavailable'; end if;
 if p_action='claim' then
   delete from hydra_ai_pilot.plans where expires<=now();
   select p.* into job from hydra_ai_pilot.plans p join hydra_ai_pilot.plan_events e using(key)
    where p.result is null and p.attempts<3 and (p.lease is null or p.lease<=now()) and e.ends>=current_date
    and (p.member is null or exists(select from hydra_ai_pilot.plans s where s.member is null and s.key=p.key and s.approved))
    order by p.attempts,e.ends,p.expires for update of p skip locked limit 1;
   if not found then return '{"state":"idle"}'; end if;
   update hydra_ai_pilot.plans set ticket=gen_random_uuid(),worker=u,lease=now()+interval '6 minutes',attempts=attempts+1
     where id=job.id returning * into job;
   select event into ev from hydra_ai_pilot.plan_events where key=job.key;
   return jsonb_build_object('ticket',job.ticket,'event',ev,'context',job.context);
 end if;
 select * into job from hydra_ai_pilot.plans where ticket=(p_payload->>'ticket')::uuid and worker=u and lease>now()
   and (expires is null or expires>now()) for update;
 if not found then raise exception 'Expired ticket'; end if;
 if p_action='submit' then
   outp=p_payload->'result';
   if job.member is not null then fields=fields||array['intro','prep','follow']; end if;
   select event into ev from hydra_ai_pilot.plan_events where key=job.key;
   if outp is null or jsonb_typeof(outp)<>'object' or not (outp ?& fields) or outp-fields<>'{}'::jsonb
    or exists(select from jsonb_each(outp) j where jsonb_typeof(j.value)<>'string' or length(trim(outp->>j.key)) not between 4 and 150
     or (outp->>j.key) ~* '[<>@]|https?://')
    or right(outp->>'question',1)<>'?' or position((outp->>'evidence') in ev::text)=0
   then raise exception 'Invalid draft'; end if;
 elsif p_action is distinct from 'fail' then raise exception 'Unknown action'; end if;
 update hydra_ai_pilot.plans set result=outp,ticket=null,lease=null,worker=null where id=job.id;
 return '{"state":"recorded"}';
end $$;
revoke all on function public.network_plan(text,jsonb,uuid) from public,anon;
grant execute on function public.network_plan(text,jsonb,uuid) to authenticated;
commit;
