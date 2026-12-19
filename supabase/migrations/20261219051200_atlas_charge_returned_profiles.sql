-- A short lease prevents simultaneous requests for the same last credit.
-- Only the provider budget is charged before fetching. No profiles or queries stored.
alter table public.atlas_search_usage add column pending_id uuid, add column pending_until timestamptz;

create function public.atlas_people_attempt(member_id uuid, operation text, request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  m date := date_trunc('month',now() at time zone 'UTC')::date;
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
  insert into public.atlas_search_usage(period,subject) values(m,member_id::text) on conflict do nothing;
  select attempts,pending_id,pending_until into personal,lease,expires
    from public.atlas_search_usage where period=m and subject=member_id::text for update;
  if operation='start' then
    if personal>=5 then result:='personal';
    elsif shared>=900 then result:='pool';
    elsif expires>clock_timestamp() then result:='busy';
    else
      shared:=shared+1;
      update public.atlas_search_usage set attempts=shared where period=m and subject='pool';
      update public.atlas_search_usage set pending_id=request_id,pending_until=clock_timestamp()+interval '30 seconds'
        where period=m and subject=member_id::text;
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
      where period=m and subject=member_id::text;
  end if;
  return jsonb_build_object('status',result,'remaining',5-personal,'poolEmpty',shared>=900,
    'reset',(m+interval '1 month')::date);
end;
$$;
revoke all on function public.atlas_people_attempt(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.atlas_people_attempt(uuid,text,uuid) to service_role;
notify pgrst,'reload schema';
