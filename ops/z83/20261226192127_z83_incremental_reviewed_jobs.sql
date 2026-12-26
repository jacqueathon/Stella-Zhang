-- Owner-only job snapshots. Keep the full-release gate and recovery queues intact.
set local lock_timeout='1s';
create function z83_private.job_current(q_in integer,id_in bigint,key_in text,body jsonb)
returns boolean language sql stable set search_path='' as $$
 select exists(
   select 1 from atlas83.work w join (
     select 7 q,id,revision from atlas_v7.tasks where q_in=7 and id=id_in
     union all select 8,id,revision from atlas_v8.tasks where q_in=8 and id=id_in
   ) t using(q,id)
   join career_feed.job_versions v using(revision)
   join career_feed.listings l on l.id=v.job_id and l.title=v.title
   join public.jobs j on j.id=l.id and j.is_active and j.title=l.title
   join public.companies c on c.id=j.company_id and c.name=l.employer
   where w.q=q_in and w.id=id_in and w.state='candidate' and w.original='draft'
   and v.job_id::text=key_in
   and not exists(select from career_feed.job_versions newer where newer.job_id=v.job_id and newer.revision>v.revision)
   and not exists(select from z83_repairs.held h where h.q=q_in and h.id=id_in)
   and jsonb_array_length(body->'evidence') between 1 and 8
   and not exists(select from jsonb_array_elements(body->'evidence') e
     where (e->>'field') not in ('duty','qualification')
     or strpos(chr(10)||v.description||chr(10),chr(10)||(e->>'quote')||chr(10))=0)
 )
$$;
revoke all on function z83_private.job_current(integer,bigint,text,jsonb) from public,anon,authenticated,service_role;

-- Activate one explicitly staged, revalidated snapshot. NULL expected means no prior batch.
create function z83_private.activate_jobs(target text,expected_live text)
returns integer language plpgsql set search_path='' as $$
declare verified integer;
begin
 if target is null or target !~ '^jobs-[a-z0-9_-]+$' then raise exception 'Invalid jobs batch'; end if;
 lock table z83_private.live in share row exclusive mode;
 if (select batch from z83_private.live) is distinct from expected_live then raise exception 'Live batch changed'; end if;
 if expected_live is not null and expected_live !~ '^jobs-' then raise exception 'Existing release is not jobs-only'; end if;
 select count(distinct i.entity) into verified
 from z83_private.items i cross join lateral z83_private.inspect_one(i.q,i.id) r
 where i.batch=target and i.surface='job' and r.surface='job' and i.entity=r.entity
 and i.fingerprint=r.fingerprint and z83_private.job_current(i.q,i.id,r.entity,r.payload);
 if verified=0 or verified<>(select count(*) from z83_private.items where batch=target)
 or not exists(select from z83_private.batches where batch=target and expected=verified)
 then raise exception 'Incomplete or changed jobs snapshot'; end if;
 insert into z83_private.live(singleton,batch,activated_at) values(true,target,now())
 on conflict(singleton) do update set batch=excluded.batch,activated_at=excluded.activated_at;
 return verified;
end $$;
revoke all on function z83_private.activate_jobs(text,text) from public,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.atlas_published_v1(p_batch text, p_kind text, p_key text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare records jsonb;
begin
 if auth.uid() is null or coalesce(auth.jwt()->>'is_anonymous','false')<>'false'
    or p_kind is null or p_kind not in ('job','company') or p_key is null or length(p_key) not between 1 and 200
    or not exists(select 1 from z83_private.live where batch=p_batch)
 then return null; end if;
 select jsonb_agg(r.payload order by r.payload->>'observed' desc,i.q,i.id) into records
 from z83_private.items i cross join lateral z83_private.inspect_one(i.q,i.id) r
 where i.batch=p_batch and i.entity=p_key and i.surface=case when p_kind='job' then 'job' else 'headline' end
 and r.fingerprint=i.fingerprint and r.entity=i.entity and r.surface=i.surface
 and case when p_batch like 'jobs-%' then r.surface='job' and z83_private.job_current(i.q,i.id,i.entity,r.payload) else true end;
 if records is null or jsonb_array_length(records)>(case when p_kind='job' then 1 else 20 end)
 then return null; end if;
 return jsonb_build_object('batch',p_batch,'kind',p_kind,'key',p_key,'status','published','rows',records);
end $function$;
