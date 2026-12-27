-- Requires 20261227231145. Does not enable serving, enrolment or publication.
set local lock_timeout='400ms';
create table z11_private.role_cards(
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null,
  revision bigint not null,
  employer text not null,
  title text not null,
  description_sha256 text not null check(description_sha256 ~ '^[0-9a-f]{64}$'),
  context text not null check(length(btrim(context)) between 40 and 2200),
  strategy text not null check(length(btrim(strategy)) between 20 and 2200),
  question text not null check(length(question) between 3 and 400 and right(question,1)='?'),
  staged_at timestamptz not null default now(),
  expires_at timestamptz not null default now()+interval '168 hours',
  check(expires_at>staged_at and expires_at<=staged_at+interval '168 hours')
);
alter table z11_private.role_cards enable row level security;
create trigger immutable_role before update on z11_private.role_cards
for each row execute function z11_private.immutable_draft();
create table z11_private.role_release(
  listing_id uuid primary key,
  card_id uuid unique not null references z11_private.role_cards(id) on delete cascade,
  reviewed_at timestamptz not null default now(),
  reviewer text not null check(btrim(reviewer)<>'')
);
alter table z11_private.role_release enable row level security;

create view z11_private.live_cards with (security_invoker=true) as
select d.* from z11_private.role_cards d
join career_feed.listings l on l.id=d.listing_id and l.title=d.title and l.employer=d.employer
join public.jobs j on j.id=l.id and j.is_active
cross join lateral (
  select x.description,x.revision from career_feed.job_versions x
  where x.job_id=l.id and x.raw_description=j.description order by x.revision desc limit 1
) v
where d.revision=v.revision and d.description_sha256=encode(sha256(convert_to(v.description,'UTF8')),'hex')
and d.staged_at<=now() and d.expires_at>now();
revoke all on z11_private.role_cards,z11_private.role_release,z11_private.live_cards
  from public,anon,authenticated,service_role;

-- Owner-only, deliberate approval per immutable, current role. No bulk auto-approval.
create function z11_private.release_role(candidate uuid, reviewer_name text) returns boolean
language plpgsql security invoker set search_path='' as $$
begin
  insert into z11_private.role_release(listing_id,card_id,reviewer)
  select listing_id,id,reviewer_name from z11_private.live_cards where id=candidate
  on conflict(listing_id) do update set card_id=excluded.card_id,reviewed_at=now(),reviewer=excluded.reviewer;
  return found;
end $$;

-- Only reviewed role content is returned. No workspace data, CVs or benchmark reads.
create function z11_private.role_api(job text, digest text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  who uuid:=auth.uid();
  opted boolean;
  flags z11_private.settings;
begin
  if who is null or (auth.jwt()->>'is_anonymous') is distinct from 'false' then return null; end if;
  select * into strict flags from z11_private.settings;
  select exists(select from z11_private.consent where owner_id=who) into opted;
  if job is null and digest is null then
    return jsonb_build_object('owner',who,'enrolled',opted,
      'available',flags.serving and (flags.accepting or opted),
      'roles',case when flags.serving and (flags.accepting or opted) then (
        select jsonb_agg(jsonb_build_object('id',d.listing_id,'employer',d.employer,'title',d.title)
          order by d.employer,d.title)
        from z11_private.live_cards d join z11_private.role_release a
          on a.card_id=d.id and a.listing_id=d.listing_id and a.reviewed_at between d.staged_at and now()
      ) end);
  end if;
  if not opted or not flags.serving or job is null or digest is null then return null; end if;
  return (select jsonb_build_object('version',11,'status','approved','owner_id',who,
    'listing_id',job,'description_sha256',digest,'reviewed_at',a.reviewed_at,
    'expires_at',d.expires_at,'context',d.context,'strategy',d.strategy,'question',d.question,'scope','role')
    from z11_private.live_cards d join z11_private.role_release a
      on a.card_id=d.id and a.listing_id=d.listing_id
    where d.listing_id::text=job and d.description_sha256=digest
      and a.reviewed_at between d.staged_at and now());
end $$;
create function public.z11_role_beta(p_listing_id text,p_description_sha256 text)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
begin
  perform set_config('response.headers','[{"Cache-Control":"private, no-store"}]',true);
  return z11_private.role_api(p_listing_id,p_description_sha256);
end $$;
revoke all on function z11_private.release_role(uuid,text),z11_private.role_api(text,text),
  public.z11_role_beta(text,text) from public,anon,authenticated,service_role;
grant execute on function z11_private.role_api(text,text),public.z11_role_beta(text,text) to authenticated;
