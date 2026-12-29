set lock_timeout='750ms';
create table hydra_intel.timelines_v23 (
  company_id uuid primary key,
  employer text not null,
  built_at timestamptz not null,
  draft jsonb not null,
  check (draft->>'state' is not distinct from 'private_draft')
);
alter table hydra_intel.timelines_v23 enable row level security;
revoke all on hydra_intel.timelines_v23 from public,anon,authenticated;

-- Only curated records, filing data and aggregate counts reach the worker.
create function public.hydra_timeline_input_v23()
returns setof jsonb language sql stable security definer set search_path='' set timezone='UTC' as $$
 select to_jsonb(src) from (
select c.id,c.name employer,p.snapshot as hiring_at,p.assembled,f.snapshot financial_at,p.openings,p.departments,p.events,p.pilot_draft,
 jsonb_array_length(p.review_leads) as review_count,
 (select count(*) from jsonb_array_elements(p.review_leads) l where l->>'reason' in ('conflicting_reports','disputed_claim') or (l->>'reason'='verify_news' and l->>'topic'='workforce' and l->>'direction' in ('adverse','mixed'))) as flagged,
 f.report from public.companies c
 join hydra_intel.packets_v21 p on p.company_id=c.id and p.employer=c.name
 join hydra_intel.financial_v22 f on f.company_id=c.id and f.employer=c.name
 order by c.id
 ) src
$$;

create function public.hydra_timeline_save_v23(batch jsonb)
returns jsonb language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare
  src jsonb; item jsonb; entry jsonb; citation jsonb; n int:=0; linked int:=0;
  event_count int; quarter_count int; allowed text[]; prev date;
begin
  perform set_config('lock_timeout','750ms',true);
  if not pg_try_advisory_xact_lock(284502396) then raise exception 'Timeline refresh already running'; end if;
  if (select sum(pg_database_size(datname)) from pg_database)>=380*1024*1024 then
    raise exception 'Timeline storage guard'; end if;
  if batch is null or jsonb_typeof(batch)<>'object' or octet_length(batch::text)>2000000 then
    raise exception 'Invalid timeline batch'; end if;

  for src in select * from public.hydra_timeline_input_v23() loop
    item:=batch->(src->>'id');
    if item->>'state' is distinct from 'private_draft'
      or item->>'employer' is distinct from src->>'employer'
      or item->'openings' is distinct from src->'openings'
      or item->'departments' is distinct from (select coalesce(jsonb_object_agg(key,value->'active'),'{}')
          from jsonb_each(src->'departments'))
      or (item->>'as_of')::date is distinct from current_date
      or (item->>'hiring_at')::timestamptz is distinct from (src->>'hiring_at')::timestamptz
      or (item->>'assembled')::timestamptz is distinct from (src->>'assembled')::timestamptz
      or (item->>'financial_at')::timestamptz is distinct from (src->>'financial_at')::timestamptz
      or least((src->>'hiring_at')::timestamptz,(src->>'financial_at')::timestamptz)<now()-interval '36 hours'
      or coalesce(length(item->>'summary'),0) not between 1 and 1400
      or jsonb_typeof(item->'timeline') is distinct from 'array'
      or jsonb_array_length(item->'timeline')>14
      or (item->>'hypothesis' is null)<>(item->>'alternative' is null)
      then raise exception 'Stale or invalid employer draft'; end if;
    prev:=current_date; event_count:=0; quarter_count:=0;
    for entry in select value from jsonb_array_elements(item->'timeline') loop
      if coalesce((entry->>'date')::date,current_date+1)>prev
        or coalesce(jsonb_array_length(entry->'links'),0)<1 then raise exception 'Unlinked timeline entry'; end if;
      prev:=(entry->>'date')::date;
      if entry->>'type'='event' then
        event_count:=event_count+1;
        allowed:=array(select e->>'url' from jsonb_array_elements(src->'events') e
              where e->>'source'='fact' and e->>'date'=entry->>'date' and e->>'direction'=entry->>'direction');
      elsif entry->>'type'='quarter' and src->'report'->>'scope'='issuer' then
        quarter_count:=quarter_count+1;
        allowed:=array(select src->'report'->'sources'->((s->>'ref')::int)->>'url'
          from jsonb_array_elements(src->'report'->'quarters') q
            cross join lateral jsonb_each(q->'metrics') m
            cross join lateral jsonb_array_elements(m.value->'sources') s
          where q->>'end'=entry->>'date');
      else raise exception 'Unsupported entry'; end if;
      for citation in select value from jsonb_array_elements(entry->'links') loop
        if coalesce(citation->>'url','') !~ '^https://' or
           (citation->>'url'=any(allowed)) is not true then raise exception 'Source mismatch'; end if;
      end loop;
    end loop;
    if (item->>'hypothesis' is not null and (event_count=0 or (src->>'flagged')::int>0))
       or (quarter_count=0 and item->'financial'->>'text' is not null)
       then raise exception 'Unsupported interpretation'; end if;
    insert into hydra_intel.timelines_v23 values ((src->>'id')::uuid,src->>'employer',now(),item)
      on conflict(company_id) do update set employer=excluded.employer,built_at=excluded.built_at,draft=excluded.draft;
    n:=n+1;
    if event_count+quarter_count>0 then linked:=linked+1;end if;
  end loop;
  if n=0 or n<>(select count(*) from public.companies) or n<>(select count(*) from jsonb_object_keys(batch))
    or linked=0 then raise exception 'Incomplete timeline roster'; end if;
  delete from hydra_intel.timelines_v23 where not batch ? company_id::text;
  return jsonb_build_object('employers',n,'with_timeline',linked);
end $$;
revoke all on function public.hydra_timeline_input_v23(),public.hydra_timeline_save_v23(jsonb) from public,anon,authenticated;
grant execute on function public.hydra_timeline_input_v23(),public.hydra_timeline_save_v23(jsonb) to service_role;
