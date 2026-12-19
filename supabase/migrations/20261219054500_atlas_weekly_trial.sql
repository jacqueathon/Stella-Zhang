-- Trial: personal credits reset Monday UTC. The provider pool still resets monthly.
-- Namespace the weekly keys so legacy counts are preserved even on Monday the 1st.
create or replace function public.atlas_people_quota(member_id uuid, reserve boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  m date := date_trunc('month',now() at time zone 'UTC')::date;
  w date := date_trunc('week',now() at time zone 'UTC')::date;
  who text := 'week:' || member_id::text;
  personal integer;
  shared integer;
  result text;
begin
  if member_id is null or reserve is null then raise exception 'Missing input'; end if;
  if reserve then
    insert into public.atlas_search_usage(period,subject) values (m,'pool') on conflict do nothing;
    perform 1 from public.atlas_search_usage where period=m and subject='pool' for update;
  end if;
  select coalesce(max(attempts) filter(where subject=who),0),
         coalesce(max(attempts) filter(where subject='pool'),0)
    into personal,shared from public.atlas_search_usage
    where (period=m and subject='pool') or (period=w and subject=who);
  if personal>=5 then result:='personal';
  elsif shared>=900 then result:='pool';
  elsif reserve and exists (select 1 from public.atlas_search_usage
    where period=w and subject=who and pending_until>clock_timestamp()) then result:='busy';
  elsif reserve then
    personal:=personal+1;
    shared:=shared+1;
    update public.atlas_search_usage set attempts=shared where period=m and subject='pool';
    insert into public.atlas_search_usage(period,subject,attempts)
      values(w,who,personal)
      on conflict(period,subject) do update set attempts=excluded.attempts;
    result:='reserved';
  else result:='ready';
  end if;
  return jsonb_build_object('status',result,'remaining',5-personal,'poolEmpty',shared>=900,
                            'reset',w+7,'poolReset',(m+interval '1 month')::date);
end;
$$;
revoke all on function public.atlas_people_quota(uuid,boolean) from public,anon,authenticated;
grant execute on function public.atlas_people_quota(uuid,boolean) to service_role;

create or replace function public.atlas_people_attempt(member_id uuid, operation text, request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  m date := date_trunc('month',now() at time zone 'UTC')::date;
  w date := date_trunc('week',now() at time zone 'UTC')::date;
  who text := 'week:' || member_id::text;
  personal integer;
  shared integer;
  lease uuid;
  expires timestamptz;
  result text;
begin
  if member_id is null or request_id is null or operation is null or
     operation not in ('quota','start','success','release') then raise exception 'Bad input'; end if;
  if operation='quota' then return public.atlas_people_quota(member_id,false); end if;
  insert into public.atlas_search_usage(period,subject) values (m,'pool') on conflict do nothing;
  select attempts into shared from public.atlas_search_usage where period=m and subject='pool' for update;
  insert into public.atlas_search_usage(period,subject) values(w,who) on conflict do nothing;
  select attempts,pending_id,pending_until into personal,lease,expires
    from public.atlas_search_usage where period=w and subject=who for update;
  if operation='start' then
    if personal>=5 then result:='personal';
    elsif shared>=900 then result:='pool';
    elsif expires>clock_timestamp() then result:='busy';
    else
      shared:=shared+1;
      update public.atlas_search_usage set attempts=shared where period=m and subject='pool';
      update public.atlas_search_usage set pending_id=request_id,pending_until=clock_timestamp()+interval '30 seconds'
        where period=w and subject=who;
      result:='reserved';
    end if;
  elsif lease is distinct from request_id then result:='stale';
  else
    if operation='success' and expires>clock_timestamp() then
      personal:=personal+1;
      result:='charged';
    else result:='released';
    end if;
    update public.atlas_search_usage set attempts=personal,pending_id=null,pending_until=null
      where period=w and subject=who;
  end if;
  return jsonb_build_object('status',result,'remaining',5-personal,'poolEmpty',shared>=900,
    'reset',w+7,'poolReset',(m+interval '1 month')::date);
end;
$$;
revoke all on function public.atlas_people_attempt(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.atlas_people_attempt(uuid,text,uuid) to service_role;

notify pgrst,'reload schema';
