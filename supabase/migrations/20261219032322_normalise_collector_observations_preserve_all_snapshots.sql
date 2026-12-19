set local lock_timeout='3s';
lock table public.job_snapshots in access exclusive mode;
create temporary table prior_observations on commit drop as select * from public.job_snapshots;
create schema collector_history;
revoke all on schema collector_history from public, anon, authenticated;
create table collector_history.states (
  job_id uuid not null references public.jobs(id),
  state_id bigint generated always as identity,
  title text not null, location text, description_hash text,
  msba_tracks text[] not null, msba_relevance text not null,
  seniority text not null, is_active boolean not null,
  primary key(job_id,state_id)
);
alter table collector_history.states enable row level security;
insert into collector_history.states(job_id,title,location,description_hash,msba_tracks,msba_relevance,seniority,is_active)
select distinct job_id,title,location,description_hash,msba_tracks,msba_relevance,seniority,is_active from prior_observations;
alter table public.job_snapshots set schema collector_history;
alter table collector_history.job_snapshots rename to observations;
alter table collector_history.observations add column state_id bigint;
update collector_history.observations o set state_id=s.state_id
from collector_history.states s where o.job_id=s.job_id and
row(o.title,o.location,o.description_hash,o.msba_tracks,o.msba_relevance,o.seniority,o.is_active)
is not distinct from row(s.title,s.location,s.description_hash,s.msba_tracks,s.msba_relevance,s.seniority,s.is_active);
alter table collector_history.observations
 alter column state_id set not null,
 add constraint observed_state_fk foreign key(job_id,state_id) references collector_history.states(job_id,state_id),
 drop column title, drop column location, drop column description_hash, drop column msba_tracks,
 drop column msba_relevance, drop column seniority, drop column is_active;
-- Keep the identical job_time_idx and unique (run_id, job_id) for run lookups.
drop index collector_history.idx_job_snapshots_job_time;
drop index collector_history.idx_job_snapshots_run;
cluster collector_history.observations using job_snapshots_pkey;
revoke all on collector_history.states,collector_history.observations from public,anon,authenticated,service_role;
grant usage on schema collector_history to service_role;
grant select on collector_history.states,collector_history.observations to service_role;
create view public.job_snapshots with(security_invoker=true) as
select o.id,o.run_id,o.job_id,o.observed_at,s.title,s.location,s.description_hash,
 s.msba_tracks,s.msba_relevance,s.seniority,s.is_active
from collector_history.observations o join collector_history.states s using(job_id,state_id);
alter view public.job_snapshots alter column observed_at set default now();
alter view public.job_snapshots alter column msba_tracks set default '{}'::text[];
alter view public.job_snapshots alter column msba_relevance set default 'unreviewed';
alter view public.job_snapshots alter column seniority set default 'unknown';
alter view public.job_snapshots alter column is_active set default true;
revoke all on public.job_snapshots from public,anon,authenticated,service_role;
grant select,insert on public.job_snapshots to service_role;
create function collector_history.write_observation() returns trigger
language plpgsql security definer set search_path='' as $fn$
declare sid bigint;
begin
 if new.id is not null then raise exception 'Snapshot ID is generated'; end if;
 select s.state_id into sid from collector_history.states s where s.job_id=new.job_id
 and row(s.title,s.location,s.description_hash,s.msba_tracks,s.msba_relevance,s.seniority,s.is_active)
 is not distinct from row(new.title,new.location,new.description_hash,new.msba_tracks,new.msba_relevance,new.seniority,new.is_active)
 limit 1;
 if sid is null then
   insert into collector_history.states(job_id,title,location,description_hash,msba_tracks,msba_relevance,seniority,is_active)
   values(new.job_id,new.title,new.location,new.description_hash,new.msba_tracks,new.msba_relevance,new.seniority,new.is_active)
   returning state_id into sid;
 end if;
 insert into collector_history.observations(run_id,job_id,observed_at,state_id)
 values(new.run_id,new.job_id,new.observed_at,sid) returning id into new.id;
 return new;
end
$fn$;
revoke all on function collector_history.write_observation() from public,anon,authenticated,service_role;
create trigger record_snapshot instead of insert on public.job_snapshots
for each row execute function collector_history.write_observation();
do $verify$
begin
 if exists ((select * from prior_observations except all select * from public.job_snapshots)
 union all (select * from public.job_snapshots except all select * from prior_observations))
 then raise exception 'Snapshot preservation failed'; end if;
 if has_table_privilege('anon','public.job_snapshots','select') or has_table_privilege('authenticated','public.job_snapshots','select')
 then raise exception 'Unexpected access'; end if;
end $verify$;
analyze collector_history.states;
analyze collector_history.observations;
notify pgrst,'reload schema';
