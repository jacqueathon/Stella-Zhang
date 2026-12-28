-- Apply atomically. No schedules, changes to V11 or client access to tables.
set local lock_timeout='400ms';
create schema z12_private;
revoke all on schema z12_private from public,anon,authenticated,service_role;
create table z12_private.control(singleton boolean primary key default true check(singleton),
  accepting boolean not null default false);
insert into z12_private.control default values;
create table z12_private.requests(
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.customer_workspaces(owner_id) on delete cascade,
  job_id uuid not null, url text not null, stamp text not null,
  requested timestamptz not null default now(),
  state text not null default 'queued' check(state in ('queued','processing','review','ready','held')),
  lease uuid, until_at timestamptz, attempts int not null default 0,
  report jsonb, reviewed_at timestamptz,
  unique(owner_id,job_id)
);
create index pending_jobs on z12_private.requests(requested) where state in ('queued','processing');
alter table z12_private.control enable row level security;
alter table z12_private.requests enable row level security;
revoke all on all tables in schema z12_private from public,anon,authenticated,service_role;

-- One canonical job snapshot. Only approved summaries and active postings qualify.
create view z12_private.sources with (security_invoker=true) as
select l.id,l.url,l.employer,l.title,l.location,v.description,v.revision,
  card.context,card.question,card.id as card_id
from career_feed.listings l join public.jobs j on j.id=l.id and j.is_active
cross join lateral (
  select revision,description from career_feed.job_versions
  where job_id=l.id and raw_description=j.description order by revision desc limit 1
) v
left join z11_private.role_release a on a.listing_id=l.id
  and exists(select from z11_private.settings where serving)
left join z11_private.live_cards card on card.id=a.card_id and card.listing_id=l.id
  and a.reviewed_at between card.staged_at and now()
where btrim(v.description)<>'';
revoke all on z12_private.sources from public,anon,authenticated,service_role;

create function z12_private.inputs(who uuid,job uuid)
returns table(stamp text,payload jsonb) language sql stable security invoker set search_path='' as $$
  select encode(sha256(convert_to(jsonb_build_array(w.revision,s.revision,s.card_id,x.data)::text,'UTF8')),'hex'),x.data
  from z12_private.sources s join public.customer_workspaces w on w.owner_id=who
  cross join lateral (select jsonb_build_object('title',s.title,'employer',s.employer,
    'location',s.location,'description',s.description,'overview',s.context,
    'skills',w.skills,'career_goal',w.career_goal,'focus',w.career_focus) data) x
  where s.id=job
$$;

create function z12_private.handle(link text, action text, listing uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  who uuid:=auth.uid(); job uuid; token text; row_data z12_private.requests;
  accepting boolean; brief text; ask text;
begin
  if who is null or (auth.jwt()->>'is_anonymous') is distinct from 'false'
    or link is null or length(link)>4096 or action is null
    or action not in ('overview','request','status','cancel') then return null; end if;
  select c.accepting into accepting from z12_private.control c;
  if action='cancel' then
    delete from z12_private.requests where owner_id=who and url=link;
    return jsonb_build_object('state','cancelled');
  end if;
  if action='status' then
    select * into row_data from z12_private.requests where owner_id=who and url=link order by requested desc limit 1;
    if not found then return jsonb_build_object('state','none','accepting',accepting); end if;
    job:=row_data.job_id;
  else
    if listing is null then return null; end if;
    select s.id,s.context,s.question into job,brief,ask from z12_private.sources s
      where s.id=listing and s.url=link;
    if not found then return null; end if;
    if action='overview' then
      return jsonb_build_object('context',brief,'question',ask,'accepting',accepting);
    end if;
    if not accepting then return jsonb_build_object('state','paused'); end if;
    perform pg_advisory_xact_lock(12012,hashtext(who::text));
  end if;
  select i.stamp into token from z12_private.inputs(who,job) i;
  if token is null then return jsonb_build_object('state','unavailable'); end if;
  if action='request' then
    select * into row_data from z12_private.requests where owner_id=who and job_id=job;
    if not found or row_data.stamp<>token or row_data.requested<=now()-interval '7 days' then
      if (select count(*) from z12_private.requests where owner_id=who and job_id<>job
        and state in ('queued','processing','review') and requested>now()-interval '7 days')>=10
        then return jsonb_build_object('state','busy'); end if;
      delete from z12_private.requests where owner_id=who and job_id=job;
      insert into z12_private.requests(owner_id,job_id,url,stamp) values(who,job,link,token)
        returning * into row_data;
    end if;
  end if;
  if row_data.stamp<>token or row_data.requested<=now()-interval '7 days' then
    return jsonb_build_object('state','stale');
  end if;
  return jsonb_build_object('state',row_data.state,'report',
    case when row_data.state='ready' and row_data.reviewed_at is not null then row_data.report end);
end $$;

create function public.z12_job(p_url text,p_action text,p_listing_id uuid default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
begin
  perform set_config('response.headers','[{"Cache-Control":"private, no-store"}]',true);
  return z12_private.handle(p_url,p_action,p_listing_id);
end $$;

-- Trusted operator only. One leased job, no account ID in the delivered payload.
create function z12_private.claim() returns jsonb language plpgsql security definer set search_path='' as $$
declare r z12_private.requests; data jsonb;
begin
  if not exists(select from z12_private.control where accepting) then return null; end if;
  update z12_private.requests set state='held',lease=null where state='processing'
    and until_at<=now() and attempts>=3;
  for r in select * from z12_private.requests where requested>now()-interval '7 days'
    and (state='queued' or (state='processing' and until_at<=now()))
    order by requested limit 10 for update skip locked loop
    select i.payload into data from z12_private.inputs(r.owner_id,r.job_id) i where i.stamp=r.stamp;
    if data is null then
      update z12_private.requests set state='held',lease=null where id=r.id;
      continue;
    end if;
    update z12_private.requests set state='processing',lease=gen_random_uuid(),
      attempts=attempts+1,until_at=now()+interval '10 minutes' where id=r.id returning * into r;
    return jsonb_build_object('id',r.id,'lease',r.lease,'input',data);
  end loop;
  return null;
end $$;

create function z12_private.submit(candidate uuid, ticket uuid, draft jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if draft is null then
    update z12_private.requests set state='held',lease=null,until_at=null
      where id=candidate and lease=ticket and state='processing' and until_at>now();
    return found;
  end if;
  if jsonb_typeof(draft)<>'object' or octet_length(draft::text)>12000 then return false; end if;
  if not draft ?& array['fit','strategy','question'] or draft-array['fit','strategy','question','role','interview','contacts']<>'{}'::jsonb
    or exists(select from jsonb_each(draft) where jsonb_typeof(value)<>'string' or length(btrim(value#>>'{}')) not between 1 and 2400)
    or right(draft->>'question',1)<>'?' then return false; end if;
  update z12_private.requests r set state='review',report=draft,lease=null,until_at=null
    where id=candidate and lease=ticket and state='processing' and until_at>now()
    and requested>now()-interval '7 days'
    and stamp=(select i.stamp from z12_private.inputs(r.owner_id,r.job_id) i);
  return found;
end $$;
create function z12_private.review(candidate uuid,approve boolean)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  update z12_private.requests r set state=case when approve then 'ready' else 'held' end,reviewed_at=now()
    where id=candidate and state='review' and requested>now()-interval '7 days'
    and stamp=(select i.stamp from z12_private.inputs(r.owner_id,r.job_id) i);
  return found;
end $$;
revoke all on all functions in schema z12_private from public,anon,authenticated,service_role;
revoke all on function public.z12_job(text,text,uuid) from public,anon,authenticated,service_role;
grant usage on schema z12_private to authenticated;
grant execute on function z12_private.handle(text,text,uuid),public.z12_job(text,text,uuid) to authenticated;
-- Deliberately no login, password or membership. Pair separately after PC testing.
create role z12_runner nologin;
grant usage on schema z12_private to z12_runner;
grant execute on function z12_private.claim(),z12_private.submit(uuid,uuid,jsonb) to z12_runner;
