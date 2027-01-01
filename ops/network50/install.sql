-- Owner opt-in only. Never part of automatic migrations.
begin;
create schema net50;
revoke all on schema net50 from public, anon, authenticated;
create table net50.device (
  singleton boolean primary key default true check(singleton),
  enabled boolean not null default false,
  fingerprint text check(fingerprint ~ '^[a-f0-9]{64}$'),
  expires timestamptz
);
insert into net50.device default values;
create table net50.jobs (
  id bigint generated always as identity primary key,
  person text not null,
  version int not null check(version > 0),
  payload jsonb not null check(jsonb_typeof(payload)='object' and octet_length(payload::text)<=16000),
  priority int not null default 0,
  state text not null default 'ready' check(state in ('ready','busy','done','dead')),
  due timestamptz not null default now(),
  lease uuid, until_at timestamptz, tries int not null default 0,
  result jsonb, finished timestamptz,
  unique(person,version)
);
create index jobs_due on net50.jobs(state,due);
alter table net50.device enable row level security;
alter table net50.jobs enable row level security;
revoke all on all tables in schema net50 from public, anon, authenticated;
create function public.net50_worker(req jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,net50 as $$
declare
  op text := req->>'op';
  j jobs;
  r jsonb := req->'result';
  t timestamptz;
begin
  -- Serialize this single device's short transactions including revocation.
  perform from device where enabled and expires>clock_timestamp()
    and fingerprint=encode(sha256(convert_to(req->>'token','UTF8')),'hex') for update;
  if not found then raise insufficient_privilege; end if;
  t:=clock_timestamp();
  if op='stats' then
    return (select jsonb_build_object(
      'ready',count(*) filter(where state='ready' and due<=t),
      'delayed',count(*) filter(where state='ready' and due>t),
      'busy',count(*) filter(where state='busy'),
      'expired',count(*) filter(where state='busy' and until_at<=t),
      'dead',count(*) filter(where state='dead'),
      'done',count(*) filter(where state='done'),
      'review',count(*) filter(where result->>'decision'='review'),
      'hour',count(*) filter(where finished>t-interval '1 hour'),
      'mean_ms',round(avg((result->>'ms')::integer))
    ) from jobs);
  elsif op='claim' then
    update jobs set state=case when tries>=3 then 'dead' else 'ready' end,
      lease=null,until_at=null where state='busy' and until_at<=t;
    if exists(select from jobs where state='busy') then return '{}'; end if;
    select * into j from jobs where state='ready' and due<=t
      order by priority desc,due,id limit 1 for update skip locked;
    if not found then return '{}'; end if;
    update jobs set state='busy',lease=gen_random_uuid(),until_at=t+interval '3 minutes',
      tries=tries+1 where id=j.id returning * into j;
    return jsonb_build_object('id',j.id,'lease',j.lease,'payload',j.payload);
  end if;
  select * into j from jobs where id=(req->>'id')::bigint and lease=(req->>'lease')::uuid
    and state='busy' and until_at>t for update;
  if not found then raise exception 'lease lost'; end if;
  if op='finish' then
    if (jsonb_typeof(r)='object' and r ?& array['decision','ms','model']
        and r-array['decision','ms','model']='{}'::jsonb
        and r->>'decision' in ('consistent','review')
        and jsonb_typeof(r->'ms')='number' and (r->>'ms')::int between 0 and 150000
        and jsonb_typeof(r->'model')='string' and r->>'model' ~ '^[A-Za-z0-9_.:/-]{1,100}$') is not true
    then raise exception 'invalid result'; end if;
    update jobs set state='done',finished=t,result=r,lease=null,until_at=null where id=j.id;
  elsif op in ('yield','fail') then
    update jobs set state=case when op='fail' and tries>=3 then 'dead' else 'ready' end,
      due=t+interval '30 seconds'*tries,tries=tries-case when op='yield' then 1 else 0 end,
      lease=null,until_at=null where id=j.id;
  else raise exception 'invalid operation';
  end if;
  return '{"ok":true}';
end $$;
revoke all on function public.net50_worker(jsonb) from public,anon,authenticated;
grant execute on function public.net50_worker(jsonb) to anon;
commit;
