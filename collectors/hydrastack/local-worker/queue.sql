-- Install once after review. Disabled until an operator registers a token digest.
begin;
create table atlas_intel.worker_access (
  singleton boolean primary key default true check(singleton),
  token_hash bytea not null check(octet_length(token_hash)=32),
  expires_at timestamptz not null
);
create table atlas_intel.worker_queue (
  company_id uuid not null, version_id uuid not null,
  state text not null default 'pending' check(state in ('pending','leased','review','held')),
  ticket uuid unique, until_at timestamptz, attempts int not null default 0,
  queued_at timestamptz not null default now(), completed_at timestamptz,
  report jsonb, primary key(company_id,version_id)
);
alter table atlas_intel.worker_access enable row level security;
alter table atlas_intel.worker_queue enable row level security;
revoke all on atlas_intel.worker_access,atlas_intel.worker_queue from public,anon,authenticated;

create function public.atlas_worker_claim(worker_token text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare picked jsonb;
begin
 if not exists(select 1 from atlas_intel.worker_access
   where expires_at>now() and token_hash=extensions.digest(worker_token,'sha256'))
 then raise exception 'Invalid worker credential'; end if;
 -- Catch up from the collector's existing durable backlog. One row per source version.
 insert into atlas_intel.worker_queue(company_id,version_id)
 select h.company_id,h.version_id from atlas_intel.pending_headlines h
 join public.companies c on c.id=h.company_id
 where c.name in ('Hadrian','Anduril Industries','SpaceX')
   and length(h.title)<=400 and h.published_at<=now()
 on conflict do nothing;
 update atlas_intel.worker_queue set state='held',ticket=null,until_at=null
 where state='leased' and until_at<=now() and attempts>=3;
 with candidate as (
   select q.company_id,q.version_id,c.name,h.title,h.published_at
   from atlas_intel.worker_queue q
   join atlas_intel.pending_headlines h using(company_id,version_id)
   join public.companies c on c.id=q.company_id
   where (q.state='pending' or (q.state='leased' and q.until_at<=now()))
     and q.attempts<3
   order by q.queued_at,h.published_at desc,q.version_id
   for update of q skip locked limit 1
 ), leased as (
   update atlas_intel.worker_queue q set state='leased',ticket=gen_random_uuid(),
     until_at=now()+interval '25 minutes',attempts=attempts+1
   from candidate x where q.company_id=x.company_id and q.version_id=x.version_id
   returning q.ticket,x.name employer,x.title,x.published_at published
 ) select to_jsonb(l) into picked from leased l;
 return picked;
end $$;

create function public.atlas_worker_finish(worker_token text,ticket uuid,report jsonb) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from atlas_intel.worker_access
   where expires_at>now() and token_hash=extensions.digest(worker_token,'sha256'))
 then raise exception 'Invalid worker credential'; end if;
 if $3 is null or octet_length($3::text)>12000 or
    coalesce($3->>'status','') not in ('review','held') or
    jsonb_typeof($3->'drafts') is distinct from 'object' or
    ($3->>'status'='review' and not (($3->'drafts') ?& array['qwen2.5:14b','gemma4:12b','gpt-oss:20b']))
 then raise exception 'Invalid draft'; end if;
 update atlas_intel.worker_queue q set state=$3->>'status',report=$3,
   completed_at=now(),ticket=null,until_at=null
 where q.ticket=$2 and q.state='leased' and q.until_at>now();
 return found;
end $$;
revoke all on function public.atlas_worker_claim(text),public.atlas_worker_finish(text,uuid,jsonb)
 from public,anon,authenticated;
grant execute on function public.atlas_worker_claim(text),public.atlas_worker_finish(text,uuid,jsonb)
 to anon;
notify pgrst,'reload schema';
commit;
