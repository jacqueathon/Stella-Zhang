-- Apply once as a single transaction. The reader and enrolment start disabled.
set local lock_timeout='400ms';
create schema z11_private;
revoke all on schema z11_private from public, anon, authenticated, service_role;

create table z11_private.settings(
  singleton boolean primary key default true check(singleton),
  accepting boolean not null default false,
  serving boolean not null default false
);
insert into z11_private.settings default values;

create table z11_private.consent(
  owner_id uuid primary key references public.customer_workspaces(owner_id) on delete cascade,
  consent_id uuid unique not null default gen_random_uuid(),
  granted_at timestamptz not null default now()
);

-- Only owner-side SQL can stage or review. No general worker or API write grant.
create table z11_private.readings(
  id uuid primary key default gen_random_uuid(),
  consent_id uuid not null references z11_private.consent(consent_id) on delete cascade,
  listing_id uuid not null,
  source_token text not null check(source_token ~ '^[0-9a-f]{64}$'),
  context text not null check(length(btrim(context)) between 1 and 2200 and context ~ '[^[:space:]]'),
  fit text check(length(fit)<=2200),
  strategy text check(length(strategy)<=2200),
  question text not null check(length(question) between 2 and 400 and right(btrim(question),1)='?'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  check(expires_at>created_at and expires_at<=created_at+interval '7 days')
);
create index readings_lookup on z11_private.readings(consent_id,listing_id);
-- A decision is attached to an immutable draft. Revocation must also prevent older approvals from resurfacing.
create table z11_private.approvals(
  reading_id uuid primary key references z11_private.readings(id) on delete cascade,
  reviewed_at timestamptz not null default now(),
  revoked_at timestamptz,
  reviewer text not null check(btrim(reviewer)<>'')
);
alter table z11_private.settings enable row level security;
alter table z11_private.consent enable row level security;
alter table z11_private.readings enable row level security;
alter table z11_private.approvals enable row level security;
revoke all on all tables in schema z11_private from public, anon, authenticated, service_role;

create function z11_private.immutable_draft() returns trigger
language plpgsql set search_path='' as $$
begin
  raise exception 'Stage a new reading for a new review';
end $$;
create trigger immutable_draft before update on z11_private.readings
for each row execute function z11_private.immutable_draft();

-- Mirror explore_job_detail's active listing and exact current description.
-- Capture before generation. The token binds consent, revisions and evidence.
create function z11_private.inputs(who uuid, job uuid)
returns table(consent_id uuid, description_sha256 text, source_token text, valid_until timestamptz)
language sql stable security invoker set search_path='' as $$
  select c.consent_id, h.digest,
    encode(sha256(convert_to(jsonb_build_array(11,c.consent_id,w.revision,r.revision,
      j.id,j.company_id,l.employer,l.title,l.location,v.revision,h.digest,
      extract(epoch from e.captured),e.inputs)::text,'UTF8')),'hex'),
    e.captured + interval '168 hours'
  from z11_private.consent c
  join public.customer_workspaces w on w.owner_id=c.owner_id
  left join public.customer_resume_vault r on r.owner_id=c.owner_id
  join public.jobs j on j.id=job and j.is_active
  join career_feed.listings l on l.id=j.id
  cross join lateral (
    select x.revision,x.description from career_feed.job_versions x
    where x.job_id=j.id and x.raw_description=j.description
    order by x.revision desc limit 1
  ) v
  cross join lateral (select encode(sha256(convert_to(v.description,'UTF8')),'hex') digest) h
  cross join lateral (
    select p.captured,p.inputs,p.employer from z2_evidence.packs p
    where p.company_id=j.company_id order by p.captured desc limit 1
  ) e
  where c.owner_id=who and btrim(v.description)<>'' and e.employer=l.employer
    and e.captured<=now() and e.captured>now()-interval '168 hours'
$$;

create function z11_private.approve(candidate uuid, reviewer_name text) returns boolean
language plpgsql security invoker set search_path='' as $$
begin
  insert into z11_private.approvals(reading_id,reviewer)
    select d.id,reviewer_name from z11_private.readings d
    join z11_private.consent c using(consent_id)
    cross join lateral z11_private.inputs(c.owner_id,d.listing_id) i
    where d.id=candidate and d.source_token=i.source_token and d.expires_at>now()
      and d.created_at between c.granted_at and now()
    on conflict do nothing;
  return found;
end $$;

create function z11_private.opt_in(enabled boolean) returns boolean
language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid();
begin
  if who is null or enabled is null then return false; end if;
  if not enabled then
    delete from z11_private.consent where owner_id=who;
    return false;
  end if;
  if (auth.jwt()->>'is_anonymous') is distinct from 'false'
    or not exists(select from z11_private.settings where accepting)
    or not exists(select from public.customer_workspaces where owner_id=who)
    then return false; end if;
  insert into z11_private.consent(owner_id) values(who) on conflict do nothing;
  return true;
end $$;

create function z11_private.lookup(job text, digest text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare who uuid:=auth.uid();
begin
  if who is null or (auth.jwt()->>'is_anonymous') is distinct from 'false'
    or job is null or job !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or digest is null or digest !~ '^[0-9a-f]{64}$'
    or not exists(select from z11_private.settings where serving)
    or not exists(select from z11_private.consent where owner_id=who)
    then return null; end if;
  return (
    select case when a.revoked_at is null and d.expires_at>now() then
      jsonb_build_object('version',11,'status','approved','owner_id',who,
      'listing_id',job,'description_sha256',digest,'reviewed_at',a.reviewed_at,
      'expires_at',least(d.expires_at,i.valid_until),'context',d.context,
      'fit',d.fit,'strategy',d.strategy,'question',d.question) end
    from z11_private.inputs(who,job::uuid) i
    join z11_private.readings d on d.consent_id=i.consent_id and d.listing_id=job::uuid
    join z11_private.approvals a on a.reading_id=d.id
    where i.description_sha256=digest and i.source_token=d.source_token
      and a.reviewed_at between d.created_at and now()
    order by a.reviewed_at desc,d.id limit 1
  );
end $$;

revoke all on all functions in schema z11_private from public, anon, authenticated, service_role;
grant usage on schema z11_private to authenticated;
grant execute on function z11_private.lookup(text,text),z11_private.opt_in(boolean) to authenticated;

create function public.z11_reviewed_reading(p_listing_id text,p_description_sha256 text)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
begin
  perform set_config('response.headers','[{"Cache-Control":"private, no-store"}]',true);
  return z11_private.lookup(p_listing_id,p_description_sha256);
end $$;
create function public.z11_reading_consent(p_enabled boolean) returns boolean
language sql security invoker set search_path='' as $$
  select z11_private.opt_in(p_enabled)
$$;
revoke all on function public.z11_reviewed_reading(text,text),public.z11_reading_consent(boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.z11_reviewed_reading(text,text),public.z11_reading_consent(boolean)
  to authenticated;
