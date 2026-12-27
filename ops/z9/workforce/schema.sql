-- Owner-only lab. No raw content, links, identities, grants to clients or schedules.
set local lock_timeout='1s';
create schema z2_workforce;
revoke all on schema z2_workforce from public, anon, authenticated, service_role;
create table z2_workforce.panel (
 company_id uuid primary key, employer text not null unique, captured timestamptz not null
);
create table z2_workforce.tallies (
 company_id uuid references z2_workforce.panel(company_id),
 topic text check(topic in ('management','workload','progression','pay','culture','flexibility','stability')),
 positive integer not null check(positive>=0), mixed integer not null check(mixed>=0),
 negative integer not null check(negative>=0),
 checked timestamptz not null check (isfinite(checked)),
 primary key(company_id,topic), check(positive+mixed+negative>=10)
);
alter table z2_workforce.panel enable row level security;
alter table z2_workforce.tallies enable row level security;
do $$
begin
 insert into z2_workforce.panel
 select company_id,employer,captured from z2_evidence.packs
 where captured='2026-12-27 02:19:36.612285+00';
 if (select count(*) from z2_workforce.panel)<>95 then raise exception 'Roster changed'; end if;
end $$;
create view z2_workforce.coverage with (security_invoker=true) as
select p.employer,t.topic,t.positive,t.mixed,t.negative,t.checked,
 case when t.topic is null then 'no evidence' else 'private review' end as state
from z2_workforce.panel p left join z2_workforce.tallies t on t.company_id=p.company_id
 and t.checked between now()-interval '24 hours' and now();
revoke all on all tables in schema z2_workforce from public,anon,authenticated,service_role;

-- Full replacement only, after operator review. No arbitrary text in tallies.
create function z2_workforce.replace_counts(packet jsonb) returns integer
language plpgsql security invoker set search_path='' as $$
declare
 stamp timestamptz;
 inserted integer;
begin
 if jsonb_typeof(packet->'counts') is distinct from 'object'
    or packet->>'through' is null then raise exception 'Missing panel'; end if;
 stamp:=(packet->>'through')::timestamptz;
 if stamp not between now()-interval '24 hours' and now() then raise exception 'Expired'; end if;
 lock table z2_workforce.tallies in exclusive mode nowait;
 if exists(select from z2_workforce.tallies where checked>stamp)
 or (select count(*) from jsonb_object_keys(packet->'counts'))<>95
 or exists(select from z2_workforce.panel
           where jsonb_typeof(packet->'counts'->employer) is distinct from 'array')
 then raise exception 'Incomplete or stale panel'; end if;
 delete from z2_workforce.tallies;
 insert into z2_workforce.tallies(company_id,topic,positive,mixed,negative,checked)
 select p.company_id,r.topic,r.positive,r.mixed,r.negative,stamp
 from z2_workforce.panel p cross join lateral jsonb_to_recordset(packet->'counts'->p.employer)
 as r(topic text,positive integer,mixed integer,negative integer);
 get diagnostics inserted=row_count;
 return inserted;
end $$;
revoke all on function z2_workforce.replace_counts(jsonb) from public,anon,authenticated,service_role;
