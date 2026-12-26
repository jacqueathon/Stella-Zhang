-- Private archive, separate from production collector / AI transactions.
create schema hs_vault;
revoke all on schema hs_vault from public,anon,authenticated,service_role;
create table hs_vault.bodies (
 fingerprint bytea primary key, body text not null
);
create table hs_vault.editions (
 feed text, identity_key text, revision text, employer text, title text, location text,
 source_url text, published timestamptz, observed timestamptz, recorded timestamptz default now(),
 fingerprint bytea references hs_vault.bodies, metadata jsonb,
 primary key(feed,identity_key,revision)
);
create table hs_vault.lifecycle(
 seq bigint generated always as identity primary key,
 feed text not null, identity_key text not null, state text not null, revision text not null,
 observed timestamptz, recorded timestamptz default now()
);
create index on hs_vault.lifecycle(feed,identity_key,seq desc);
create table hs_vault.heads(
 feed text, identity_key text, state text not null, revision text not null, first_seen timestamptz, last_seen timestamptz,
 primary key(feed,identity_key)
);
create table hs_vault.runs(started timestamptz primary key default clock_timestamp(),added int,events int,bytes bigint);
create function hs_vault.save() returns integer language plpgsql set search_path=pg_catalog set lock_timeout='1s' set jit=off as $$
declare added int; changes int;
begin
 if not pg_try_advisory_xact_lock(hashtext('hs_vault.save')) then return 0; end if;
 if pg_database_size(current_database())>340000000 then raise exception 'Archive space guard. Review storage before continuing.'; end if;
 create temporary table incoming on commit drop as
 with current_rows as (
 select 'local' feed,j.id::text k,c.name employer,j.title,j.location,j.source_url,j.posted_at published,
 j.first_seen_at first_seen,j.last_seen_at observed,j.description body,
 case when j.is_active then 'active' when j.is_active=false then 'inactive' else 'unknown' end state,
 jsonb_build_object('provider',r.provider,'external',r.external_id,'employment_type',j.employment_type) meta
 from public.jobs j join public.companies c on c.id=j.company_id left join public.job_source_records r on r.job_id=j.id
 union all
 select 'workday',w.source_id::text||'/'||w.requisition,c.employer_name,w.title,w.location,w.source_url,null,
 w.first_seen_at,w.last_seen_at,w.description,'listed',jsonb_build_object('external',w.requisition)
 from public.workday_daily_jobs w join public.collector_sources c on c.id=w.source_id where w.requisition is not null
 ), live as (
 select *,encode(sha256(convert_to(jsonb_build_array(employer,title,location,source_url,extract(epoch from published),body,meta)::text,'UTF8')),'hex') rev
 from current_rows
 ), history as (
 select * from live
 union all
 select 'version',v.job_id::text,c.name,v.title,v.location,null,null,v.captured_at,v.source_seen_at,v.raw_description,
 null,null,v.revision::text from career_feed.job_versions v
 left join public.jobs j on j.id=v.job_id left join public.companies c on c.id=j.company_id
 where not exists(select from hs_vault.editions e where (e.feed,e.identity_key,e.revision)=('version',v.job_id::text,v.revision::text))
 union all
 select 'remote',v.source_id::text||'/'||v.external_id,c.employer_name,v.payload->>'title',v.payload->>'location',
 v.payload->>'url',null,o.earliest,o.latest,v.payload->>'description',null,v.payload-'description',v.id::text
 from hs_remote.versions v left join public.collector_sources c on c.id=v.source_id
 left join (select version,min(observed) earliest,max(observed) latest from hs_remote.seen join hs_remote.scans on scan=id group by version)o on o.version=v.id
 where not exists(select from hs_vault.editions e where (e.feed,e.identity_key,e.revision)=('remote',v.source_id::text||'/'||v.external_id,v.id::text))
 )
 , hashed as materialized (select *,sha256(convert_to(body,'UTF8')) fp from history)
 select feed,k,employer,title,location,source_url,published,first_seen,observed,state,meta,rev,fp,
 case when fp is not null and not exists(select from hs_vault.bodies where fingerprint=fp) and
 row_number() over(partition by fp order by feed,k,rev)=1 then body end body from hashed;
 create index on pg_temp.incoming(feed,k);
 analyze pg_temp.incoming;
 insert into hs_vault.bodies select fp,body from pg_temp.incoming where body is not null
 and not exists(select from hs_vault.bodies where fingerprint=fp) on conflict do nothing;
 insert into hs_vault.editions(feed,identity_key,revision,employer,title,location,source_url,published,observed,fingerprint,metadata)
 select feed,k,rev,employer,title,location,source_url,published,observed,fp,meta from pg_temp.incoming
 on conflict do nothing;
 get diagnostics added=row_count;
 insert into hs_vault.lifecycle(feed,identity_key,state,revision,observed)
 select i.feed,i.k,case when h.state='inactive' and i.state='active' then 'reopened'
 when h.state='absent' then 'returned-'||i.state else i.state end,i.rev,i.observed
 from pg_temp.incoming i left join hs_vault.heads h on h.feed=i.feed and h.identity_key=i.k
 where i.state is not null and (h.state,h.revision) is distinct from (i.state,i.rev)
 union all
 select h.feed,h.identity_key,'absent',h.revision,h.last_seen from hs_vault.heads h
 where h.state<>'absent' and not exists(select from pg_temp.incoming i where i.feed=h.feed and i.k=h.identity_key);
 get diagnostics changes=row_count;
 update hs_vault.heads h set state='absent' where h.state<>'absent'
 and not exists(select from pg_temp.incoming i where i.feed=h.feed and i.k=h.identity_key);
 insert into hs_vault.heads as h
 select feed,k,state,rev,first_seen,observed from pg_temp.incoming where state is not null
 on conflict(feed,identity_key) do update set state=excluded.state,revision=excluded.revision,last_seen=greatest(h.last_seen,excluded.last_seen)
 where (h.state,h.revision,h.last_seen) is distinct from (excluded.state,excluded.revision,excluded.last_seen);
 insert into hs_vault.runs(added,events,bytes) values(added,changes,(select sum(pg_total_relation_size(oid)) from pg_class where relnamespace='hs_vault'::regnamespace and relkind='r'));
 return added;
end $$;
revoke all on function hs_vault.save() from public,anon,authenticated,service_role;
revoke all on all tables in schema hs_vault from public,anon,authenticated,service_role;
