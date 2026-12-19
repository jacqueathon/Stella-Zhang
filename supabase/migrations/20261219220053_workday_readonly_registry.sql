create or replace function public.record_daily_workday(p_source uuid,p_token text,p_result jsonb)
returns integer language plpgsql security invoker set search_path='' as $$
declare n integer:=0; j jsonb;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_source::text, 63));
 perform 1 from public.collector_sources where id=p_source and provider='workday'
  and board_token=p_token and board_token in ('edwards:wd5:EdwardsCareers','ingrammicro:wd5:IngramMicro')
  and not enabled and validation_status='source_pending' and region_filter='oc_la';
 if not found then raise exception 'Workday source no longer eligible'; end if;
 if exists(select 1 from public.workday_daily_state where source_id=p_source and next_attempt>now())
 then raise exception 'Workday cooldown active'; end if;
 for j in select value from jsonb_array_elements(p_result->'jobs') loop
  insert into public.workday_daily_jobs(source_id,requisition,title,location,description,source_url,employment_type)
   values(p_source,j->>'requisition',j->>'title',j->>'location',j->>'description',j->>'source_url',j->>'employment_type')
   on conflict(source_id,requisition) do update set title=excluded.title,location=excluded.location,
   description=excluded.description,source_url=excluded.source_url,employment_type=excluded.employment_type,last_seen_at=now();
  n:=n+1;
 end loop;
 insert into public.workday_daily_state(source_id,cursor,status,failures,requests,jobs_saved,next_attempt)
  values(p_source,p_result->'cursor',p_result->>'status',(p_result->>'failures')::int,(p_result->>'requests')::int,n,
   (p_result->>'next_attempt')::timestamptz)
  on conflict(source_id) do update set cursor=excluded.cursor,status=excluded.status,failures=excluded.failures,
   requests=excluded.requests,jobs_saved=n,last_attempt=now(),next_attempt=excluded.next_attempt;
 return n;
end $$;
revoke all on function public.record_daily_workday(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.record_daily_workday(uuid,text,jsonb) to service_role;
