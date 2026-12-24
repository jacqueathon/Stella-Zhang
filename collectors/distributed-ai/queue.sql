-- Independent public-source pilot. No existing relations/functions or workflows modified.
-- Disabled by default; no real worker enrolments. Database-owner setup only.
begin;
create schema hydra_ai_pilot;
revoke all on schema hydra_ai_pilot from public,anon,authenticated;
create table hydra_ai_pilot.control (singleton boolean primary key check(singleton), enabled boolean not null default false);
insert into hydra_ai_pilot.control(singleton) values(true);
create table hydra_ai_pilot.nodes (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 name text unique not null check(name in ('zal','jordan','producer')),
 kinds text[] not null check(kinds <@ array['event','article']::text[]),
 producer boolean not null default false,
 enabled boolean not null default false
);
create table hydra_ai_pilot.sources (
 kind text not null check(kind in ('event','article')), host text not null, primary key(kind,host)
);
insert into hydra_ai_pilot.sources values ('event','ics.uci.edu'),('event','merage.uci.edu');
insert into hydra_ai_pilot.sources(kind,host) values
('article','about.doordash.com'),
('article','actionlife.com'),
('article','aegworldwide.com'),
('article','anduril.com'),
('article','appliedintuition.com'),
('article','aprio.com'),
('article','aventon.com'),
('article','axs.com'),
('article','blog.playstation.com'),
('article','blog.twitch.tv'),
('article','buckmason.com'),
('article','certifiedgroup.com'),
('article','chaosinc.com'),
('article','cimgroup.com'),
('article','compa.ai'),
('article','compassx.com'),
('article','complex.com'),
('article','courtavenue.com'),
('article','crosscountry-consulting.com'),
('article','cx2.com'),
('article','discord.com'),
('article','discoverycube.org'),
('article','divergent3d.com'),
('article','eggsunlimited.com'),
('article','experian.com'),
('article','fanatics.com'),
('article','fieldai.com'),
('article','figma.com'),
('article','fluxergy.com'),
('article','gengalactic.com'),
('article','goodleap.com'),
('article','greatgray.com'),
('article','hadrian.co'),
('article','hcvt.com'),
('article','iceye.us'),
('article','ipsy.com'),
('article','la28.org'),
('article','lightspark.com'),
('article','liquid-iv.com'),
('article','machindustries.com'),
('article','madhappy.com'),
('article','mediaalpha.com'),
('article','merceradvisors.com'),
('article','mgproperties.com'),
('article','milliondollarbabyco.com'),
('article','mobilityware.com'),
('article','mtch.com'),
('article','naughtydog.com'),
('article','nca.ncsoft.com'),
('article','newsroom.roku.com'),
('article','olsson.com'),
('article','openx.com'),
('article','outpost.us'),
('article','philzcoffee.com'),
('article','pillarspace.com'),
('article','plugmotors.com'),
('article','pointb.com'),
('article','power-solutions.tae.com'),
('article','quickrelease.co.uk'),
('article','rclco.com'),
('article','redbull.com'),
('article','redditinc.com'),
('article','relativityspace.com'),
('article','restaurant365.com'),
('article','rexfordindustrial.com'),
('article','rivianvw.tech'),
('article','rocketlabcorp.com'),
('article','rpa.com'),
('article','saviynt.com'),
('article','scale.com'),
('article','sensortower.com'),
('article','servicechampions.com'),
('article','singerlewak.com'),
('article','solidcore.co'),
('article','soundventures.com'),
('article','spacex.com'),
('article','sweetjames.com'),
('article','tcl.com'),
('article','tenantinc.com'),
('article','terranorbital.com'),
('article','tevora.com'),
('article','thereformation.com'),
('article','thetradedesk.com'),
('article','trace3.com'),
('article','transgridenergy.com'),
('article','tripalink.com'),
('article','trueanomaly.space'),
('article','vastspace.com'),
('article','veeva.com'),
('article','verkada.com'),
('article','vesync.com'),
('article','viantinc.com'),
('article','waremalcomb.com'),
('article','wearfigs.com'),
('article','www.about.doordash.com'),
('article','www.actionlife.com'),
('article','www.aegworldwide.com'),
('article','www.anduril.com'),
('article','www.appliedintuition.com'),
('article','www.aprio.com'),
('article','www.aventon.com'),
('article','www.axs.com'),
('article','www.blog.playstation.com'),
('article','www.blog.twitch.tv'),
('article','www.buckmason.com'),
('article','www.certifiedgroup.com'),
('article','www.chaosinc.com'),
('article','www.cimgroup.com'),
('article','www.compa.ai'),
('article','www.compassx.com'),
('article','www.complex.com'),
('article','www.courtavenue.com'),
('article','www.crosscountry-consulting.com'),
('article','www.cx2.com'),
('article','www.discord.com'),
('article','www.discoverycube.org'),
('article','www.divergent3d.com'),
('article','www.eggsunlimited.com'),
('article','www.experian.com'),
('article','www.fanatics.com'),
('article','www.fieldai.com'),
('article','www.figma.com'),
('article','www.fluxergy.com'),
('article','www.gengalactic.com'),
('article','www.goodleap.com'),
('article','www.greatgray.com'),
('article','www.hadrian.co'),
('article','www.hcvt.com'),
('article','www.iceye.us'),
('article','www.ipsy.com'),
('article','www.la28.org'),
('article','www.lightspark.com'),
('article','www.liquid-iv.com'),
('article','www.machindustries.com'),
('article','www.madhappy.com'),
('article','www.mediaalpha.com'),
('article','www.merceradvisors.com'),
('article','www.mgproperties.com'),
('article','www.milliondollarbabyco.com'),
('article','www.mobilityware.com'),
('article','www.mtch.com'),
('article','www.naughtydog.com'),
('article','www.nca.ncsoft.com'),
('article','www.newsroom.roku.com'),
('article','www.olsson.com'),
('article','www.openx.com'),
('article','www.outpost.us'),
('article','www.philzcoffee.com'),
('article','www.pillarspace.com'),
('article','www.plugmotors.com'),
('article','www.pointb.com'),
('article','www.power-solutions.tae.com'),
('article','www.quickrelease.co.uk'),
('article','www.rclco.com'),
('article','www.redbull.com'),
('article','www.redditinc.com'),
('article','www.relativityspace.com'),
('article','www.restaurant365.com'),
('article','www.rexfordindustrial.com'),
('article','www.rivianvw.tech'),
('article','www.rocketlabcorp.com'),
('article','www.rpa.com'),
('article','www.saviynt.com'),
('article','www.scale.com'),
('article','www.sensortower.com'),
('article','www.servicechampions.com'),
('article','www.singerlewak.com'),
('article','www.solidcore.co'),
('article','www.soundventures.com'),
('article','www.spacex.com'),
('article','www.sweetjames.com'),
('article','www.tcl.com'),
('article','www.tenantinc.com'),
('article','www.terranorbital.com'),
('article','www.tevora.com'),
('article','www.thereformation.com'),
('article','www.thetradedesk.com'),
('article','www.trace3.com'),
('article','www.transgridenergy.com'),
('article','www.tripalink.com'),
('article','www.trueanomaly.space'),
('article','www.vastspace.com'),
('article','www.veeva.com'),
('article','www.verkada.com'),
('article','www.vesync.com'),
('article','www.viantinc.com'),
('article','www.waremalcomb.com'),
('article','www.wearfigs.com'),
('article','www.ziprecruiter.com'),
('article','www.zoox.com'),
('article','ziprecruiter.com'),
('article','zoox.com');
create table hydra_ai_pilot.jobs (
 id bigint generated always as identity primary key,
 kind text not null check(kind in ('event','article')),
 input jsonb not null,
 input_hash text not null,
 stage text not null check(stage in ('primary','verify')),
 preferred text not null check(preferred in ('zal','jordan')),
 status text not null default 'queued' check(status in ('queued','leased','done','dead')),
 available_at timestamptz not null default now(),
 fallback_at timestamptz not null default now()+interval '10 minutes',
 created_at timestamptz not null default now(),
 attempts integer not null default 0 check(attempts between 0 and 3),
 lease_owner uuid references auth.users(id) on delete set null,
 lease_token uuid,
 lease_until timestamptz,
 leased_model text,
 worker_name text,
 primary_id bigint references hydra_ai_pilot.jobs(id),
 result jsonb,
 elapsed_ms integer,
 validation_state text check(validation_state in ('needs_review','disagreement','insufficient_evidence')),
 last_failure text,
 unique(kind,input_hash,stage)
);
create index hydra_ai_pilot_claim on hydra_ai_pilot.jobs(status,available_at,fallback_at,id);
alter table hydra_ai_pilot.control enable row level security;
alter table hydra_ai_pilot.nodes enable row level security;
alter table hydra_ai_pilot.sources enable row level security;
alter table hydra_ai_pilot.jobs enable row level security;
revoke all on all tables in schema hydra_ai_pilot from public,anon,authenticated;
revoke all on all sequences in schema hydra_ai_pilot from public,anon,authenticated;

-- Validator uses only the job's public source; it never references any other database.
create function hydra_ai_pilot.valid_result(k text, inp jsonb, r jsonb)
returns boolean language plpgsql immutable set search_path='' as $$
declare item jsonb; label text; quotes text[]:=array[]::text[]; labels text[]:=array[]::text[];
 allowed text[]; q text; source text:=coalesce(inp->>'title','')||' '||coalesce(inp->>'source_excerpt','');
begin
 if r is null or jsonb_typeof(r) is distinct from 'object'
 or r-array['signals','questions','uncertainties']<>'{}'::jsonb
 or not(r ?& array['signals','questions','uncertainties'])
 or jsonb_typeof(r->'signals') is distinct from 'array'
 or jsonb_typeof(r->'questions') is distinct from 'array'
 or jsonb_typeof(r->'uncertainties') is distinct from 'array' then return false;end if;
 if octet_length(r::text)>10000 or jsonb_array_length(r->'signals')>6 or jsonb_array_length(r->'questions')>4 or jsonb_array_length(r->'uncertainties')>4 then return false;end if;
 allowed:=case when k='event' then array['data','marketing','finance','healthcare','technology','cybersecurity','entrepreneurship','policy','strategy','law','media','careers'] else array['expansion','hiring','investment','product','partnership','restructuring','financial_results','regulation','operations','research'] end;
 for item in select value from jsonb_array_elements(r->'signals') loop
  if jsonb_typeof(item) is distinct from 'object' or item-array['label','quote']<>'{}'::jsonb or not(item ?& array['label','quote']) or jsonb_typeof(item->'label') is distinct from 'string' or jsonb_typeof(item->'quote') is distinct from 'string' then return false;end if;
  label:=item->>'label';q:=item->>'quote';
  if not(label=any(allowed)) or label=any(labels) or length(btrim(q))<3 or length(q)>220 or strpos(source,q)=0 then return false;end if;
  labels:=array_append(labels,label);
 end loop;
 for item in select value from jsonb_array_elements(r->'questions') loop
  if k<>'event' or jsonb_typeof(item) is distinct from 'string' or length(item#>>'{}') not between 3 and 240 or right(btrim(item#>>'{}'),1)<>'?' then return false;end if;
 end loop;
 for item in select value from jsonb_array_elements(r->'uncertainties') loop
  if jsonb_typeof(item) is distinct from 'string' or length(item#>>'{}') not between 1 and 240 then return false;end if;
 end loop;
 return true;
end $$;

-- Private SECURITY DEFINER entry point. All privileges are gated by auth.uid()
-- and a purpose-built, disabled-by-default worker registry. Public wrapper is INVOKER.
create function hydra_ai_pilot.dispatch(p_action text,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare n hydra_ai_pilot.nodes; j hydra_ai_pilot.jobs; parent hydra_ai_pilot.jobs;
 inp jsonb; k text; h text; digest text; jid bigint; token uuid; pm text; vm text;
 r jsonb; elapsed integer; verdict text; labels text[]; labels2 text[]; counts jsonb;
begin
 if auth.uid() is null then raise exception 'AI pilot access denied' using errcode='42501';end if;
 select * into n from hydra_ai_pilot.nodes where owner_id=auth.uid() and enabled for update;
 if not found then raise exception 'AI pilot access denied' using errcode='42501';end if;
 if jsonb_typeof(p_payload) is distinct from 'object' or octet_length(p_payload::text)>18000 then raise exception 'Bad payload';end if;
 if p_action='enqueue' then
  if not n.producer then raise exception 'Producer required' using errcode='42501';end if;
  if not (select enabled from hydra_ai_pilot.control where singleton) then raise exception 'Pilot paused';end if;
  if p_payload-array['kind','input','public_attested']<>'{}'::jsonb or p_payload->'public_attested' is distinct from 'true'::jsonb then raise exception 'Public source attestation required';end if;
  k:=p_payload->>'kind'; inp:=p_payload->'input';
  if k is null or k not in ('event','article') or jsonb_typeof(inp) is distinct from 'object'
   or inp-array['source_id','source_url','title','source_excerpt','source_date']<>'{}'::jsonb
   or not(inp ?& array['source_id','source_url','title','source_excerpt','source_date'])
   or exists(select 1 from jsonb_each(inp) e where jsonb_typeof(e.value) is distinct from 'string') then raise exception 'Invalid public source shape';end if;
  if length(inp->>'title') not between 3 and 240 or length(inp->>'source_excerpt')>2000
   or length(inp->>'source_id') not between 1 and 128 or length(inp->>'source_date')>64
   or length(inp->>'source_url')>500 or (inp->>'source_url') !~ '^https://[a-z0-9.-]+/[^?#[:space:]]*$'
   or (inp->>'source_id') !~ '^[a-zA-Z0-9._:-]+$'
   or ((inp->>'title')||' '||(inp->>'source_excerpt')) ~* '[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}' then raise exception 'Unsafe or oversized source';end if;
  h:=substring(inp->>'source_url' from '^https://([^/]+)/');
  if not exists(select 1 from hydra_ai_pilot.sources where kind=k and host=h) then raise exception 'Source host not approved';end if;
  digest:=encode(sha256(convert_to(inp::text,'UTF8')),'hex');
  select id into jid from hydra_ai_pilot.jobs where kind=k and input_hash=digest and stage='primary';
  if found then return jsonb_build_object('id',jid,'deduplicated',true);end if;
  -- Serialise producers only while enforcing the quota. Do not lock any existing project tables.
  perform pg_advisory_xact_lock(761023144);
  if (select count(*) from hydra_ai_pilot.jobs where stage='primary')>=2500 or (select count(*) from hydra_ai_pilot.jobs where stage='primary' and created_at>now()-interval '24 hours')>=200 then raise exception 'Pilot queue quota reached';end if;
  insert into hydra_ai_pilot.jobs(kind,input,input_hash,stage,preferred) values (k,inp,digest,'primary',case when k='event' then 'jordan' else 'zal' end)
    on conflict(kind,input_hash,stage) do nothing returning id into jid;
  if jid is null then select id into jid from hydra_ai_pilot.jobs where kind=k and input_hash=digest and stage='primary';return jsonb_build_object('id',jid,'deduplicated',true);end if;
  return jsonb_build_object('id',jid,'deduplicated',false);
 elsif p_action='claim' then
  if n.name='producer' then raise exception 'Worker required' using errcode='42501';end if;
  if not (select enabled from hydra_ai_pilot.control where singleton) then return null;end if;
  pm:=p_payload->>'primary_model';vm:=p_payload->>'verify_model';
  if pm is null or pm !~ '^[a-zA-Z0-9_.:/-]{1,100}$' or (vm is not null and vm !~ '^[a-zA-Z0-9_.:/-]{1,100}$') then raise exception 'Invalid model';end if;
  -- Expired leases become eligible; max attempts explicitly dead-lettered.
  update hydra_ai_pilot.jobs set status='dead',last_failure='lease_exhausted',lease_token=null where status='leased' and lease_until<=now() and attempts>=3;
  if exists(select 1 from hydra_ai_pilot.jobs where status='leased' and lease_owner=n.owner_id and lease_until>now()) then return null;end if;
  select x.* into j from hydra_ai_pilot.jobs x left join hydra_ai_pilot.jobs p on p.id=x.primary_id
   where x.kind=any(n.kinds) and x.attempts<3 and ((x.status='queued' and x.available_at<=now()) or (x.status='leased' and x.lease_until<=now()))
    and (x.preferred=n.name or x.fallback_at<=now())
    and (x.stage='primary' or (p.worker_name<>n.name and vm is not null and p.leased_model<>vm))
   order by (x.preferred=n.name) desc,x.created_at,x.id limit 1 for update of x skip locked;
  if not found then return null;end if;
  token:=gen_random_uuid();
  update hydra_ai_pilot.jobs set status='leased',attempts=attempts+1,lease_owner=n.owner_id,lease_token=token,
   lease_until=now()+interval '5 minutes',leased_model=case when j.stage='primary' then pm else vm end,worker_name=n.name where id=j.id returning * into j;
  return jsonb_build_object('id',j.id,'kind',j.kind,'input',j.input,'input_hash',j.input_hash,'stage',j.stage,'lease_token',token,'model',j.leased_model,'attempt',j.attempts);
 elsif p_action in ('finish','fail') then
  jid:=(p_payload->>'id')::bigint;token:=(p_payload->>'lease_token')::uuid;
  select * into j from hydra_ai_pilot.jobs where id=jid and status='leased' and lease_owner=n.owner_id and lease_token=token and lease_until>now() for update;
  if not found then raise exception 'Lease invalid or expired' using errcode='42501';end if;
  if p_action='fail' then
   if coalesce(p_payload->>'reason','') not in ('inference','invalid_output','network','model_unavailable') then raise exception 'Invalid failure reason';end if;
   update hydra_ai_pilot.jobs set status=case when attempts>=3 then 'dead' else 'queued' end,available_at=now()+interval '30 seconds'*attempts,
    fallback_at=least(fallback_at,now()),last_failure=p_payload->>'reason',lease_token=null,lease_until=null where id=j.id;
   return jsonb_build_object('accepted',true);
  end if;
  r:=p_payload->'result';elapsed:=(p_payload->>'elapsed_ms')::integer;
  if elapsed is null or elapsed<0 or elapsed>240000 or not hydra_ai_pilot.valid_result(j.kind,j.input,r) then raise exception 'Invalid result';end if;
  if j.stage='primary' then
   update hydra_ai_pilot.jobs set status='done',result=r,elapsed_ms=elapsed,lease_token=null,lease_until=null where id=j.id;
   insert into hydra_ai_pilot.jobs(kind,input,input_hash,stage,preferred,primary_id) values(j.kind,j.input,j.input_hash,'verify',case when n.name='zal' then 'jordan' else 'zal' end,j.id) on conflict(kind,input_hash,stage) do nothing;
   return jsonb_build_object('accepted',true,'status','waiting_for_verification');
  end if;
  select * into parent from hydra_ai_pilot.jobs where id=j.primary_id for update;
  select coalesce(array_agg(value->>'label' order by value->>'label'),array[]::text[]) into labels from jsonb_array_elements(parent.result->'signals');
  select coalesce(array_agg(value->>'label' order by value->>'label'),array[]::text[]) into labels2 from jsonb_array_elements(r->'signals');
  verdict:=case when cardinality(labels)=0 or cardinality(labels2)=0 then 'insufficient_evidence' when labels=labels2 then 'needs_review' else 'disagreement' end;
  update hydra_ai_pilot.jobs set status='done',result=r,elapsed_ms=elapsed,validation_state=verdict,lease_token=null,lease_until=null where id=j.id;
  update hydra_ai_pilot.jobs set validation_state=verdict where id=parent.id;
  return jsonb_build_object('accepted',true,'status',verdict);
 elsif p_action='status' then
  select coalesce(jsonb_object_agg(status,total),'{}'::jsonb) into counts from (select status,count(*) total from hydra_ai_pilot.jobs group by status) t;
  return jsonb_build_object('node',n.name,'enabled',(select enabled from hydra_ai_pilot.control where singleton),'counts',counts);
 elsif p_action='review' then
  if not n.producer then raise exception 'Producer required' using errcode='42501';end if;
  jid:=(p_payload->>'id')::bigint;
  select * into j from hydra_ai_pilot.jobs where id=jid and stage='primary' and status='done';
  if not found then return null;end if;
  select * into parent from hydra_ai_pilot.jobs where primary_id=j.id and stage='verify';
  return jsonb_build_object('id',j.id,'kind',j.kind,'input',j.input,'input_hash',j.input_hash,'primary_model',j.leased_model,'primary_result',j.result,'primary_ms',j.elapsed_ms,'verify_model',parent.leased_model,'verify_result',parent.result,'verify_ms',parent.elapsed_ms,'status',coalesce(j.validation_state,'waiting_for_verification'));
 end if;
 raise exception 'Unknown pilot action';
end $$;
revoke all on function hydra_ai_pilot.valid_result(text,jsonb,jsonb) from public,anon,authenticated;
revoke all on function hydra_ai_pilot.dispatch(text,jsonb) from public,anon,authenticated;
-- Authenticated role can call the dispatcher only through its own identity,
-- cannot select/insert/update any queue relation or enrol a node.
grant usage on schema hydra_ai_pilot to authenticated;
grant execute on function hydra_ai_pilot.dispatch(text,jsonb) to authenticated;
create function public.hydra_ai_pilot(p_action text,p_payload jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select hydra_ai_pilot.dispatch(p_action,p_payload)
$$;
revoke all on function public.hydra_ai_pilot(text,jsonb) from public,anon,authenticated;
grant execute on function public.hydra_ai_pilot(text,jsonb) to authenticated;
commit;
