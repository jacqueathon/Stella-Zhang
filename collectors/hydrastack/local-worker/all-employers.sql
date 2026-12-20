-- Requires the original queue.sql. Keep the existing identity, privileges and tickets.
do $guard$
begin
 if to_regprocedure('public.atlas_worker_claim(text)') is null then
   raise exception 'Install the base worker queue first';
 end if;
end $guard$;
CREATE OR REPLACE FUNCTION public.atlas_worker_claim(worker_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare picked jsonb;
begin
 if not exists(select 1 from atlas_intel.worker_access
   where expires_at>now() and token_hash=extensions.digest(worker_token,'sha256'))
 then raise exception 'Invalid worker credential'; end if;
 -- Catch up from the collector's existing durable backlog. One row per source version.
 insert into atlas_intel.worker_queue(company_id,version_id)
 select h.company_id,h.version_id from atlas_intel.pending_headlines h
 join public.companies c on c.id=h.company_id
 where length(h.title)<=400 and h.published_at<=now()
   and not exists (select from atlas_intel.worker_queue existing
     where existing.company_id=h.company_id and existing.version_id=h.version_id)
 on conflict do nothing;
 update atlas_intel.worker_queue set state='held',ticket=null,until_at=null
 where state='leased' and until_at<=now() and attempts>=3;
 with served as (
   select company_id,max(case when state='leased' then until_at - interval '25 minutes'
     else completed_at end) last_turn
   from atlas_intel.worker_queue where state <> 'pending' group by company_id
 ), candidate as (
   select q.company_id,q.version_id,c.name,h.title,h.published_at
   from atlas_intel.worker_queue q
   join atlas_intel.pending_headlines h using(company_id,version_id)
   join public.companies c on c.id=q.company_id
   left join served s on s.company_id=q.company_id
   where length(h.title)<=400 and h.published_at<=now()
     and (q.state='pending' or (q.state='leased' and q.until_at<=now()))
     and q.attempts<3
   order by s.last_turn asc nulls first,
     (h.title ~* '\m(hiring|hires?|recruiting|openings|vacancies|jobs|expansion|expands|layoffs)\M') desc,
     h.published_at desc,q.queued_at,q.company_id,q.version_id
   for update of q skip locked limit 1
 ), leased as (
   update atlas_intel.worker_queue q set state='leased',ticket=gen_random_uuid(),
     until_at=now()+interval '25 minutes',attempts=attempts+1
   from candidate x where q.company_id=x.company_id and q.version_id=x.version_id
   returning q.ticket,x.name employer,x.title,x.published_at published
 ) select to_jsonb(l) into picked from leased l;
 return picked;
end $function$;
-- Populate immediately and repeat idempotently on every authorised claim.
insert into atlas_intel.worker_queue(company_id,version_id)
 select h.company_id,h.version_id from atlas_intel.pending_headlines h
 join public.companies c on c.id=h.company_id
 where length(h.title)<=400 and h.published_at<=now()
   and not exists (select from atlas_intel.worker_queue existing
     where existing.company_id=h.company_id and existing.version_id=h.version_id)
 on conflict do nothing;
