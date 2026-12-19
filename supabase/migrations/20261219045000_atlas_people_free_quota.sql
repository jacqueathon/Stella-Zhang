-- Only the Edge Function may reserve search attempts. No queries or profile results.
create table public.atlas_search_usage (
  period date not null,
  subject text not null,
  attempts integer not null default 0 check(attempts between 0 and (case when subject='pool' then 900 else 5 end)),
  primary key(period,subject)
);
alter table public.atlas_search_usage enable row level security;
revoke all on public.atlas_search_usage from public,anon,authenticated,service_role;

create function public.atlas_people_quota(member_id uuid, reserve boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  m date := date_trunc('month',now() at time zone 'UTC')::date;
  personal integer;
  shared integer;
  result text;
begin
  if member_id is null or reserve is null then raise exception 'Missing input'; end if;
  if reserve then
    insert into public.atlas_search_usage(period,subject) values (m,'pool') on conflict do nothing;
    perform 1 from public.atlas_search_usage where period=m and subject='pool' for update;
  end if;
  select coalesce(max(attempts) filter(where subject=member_id::text),0),
         coalesce(max(attempts) filter(where subject='pool'),0)
    into personal,shared from public.atlas_search_usage
    where period=m and subject in ('pool',member_id::text);
  if personal>=5 then result:='personal';
  elsif shared>=900 then result:='pool';
  elsif reserve then
    personal:=personal+1;
    shared:=shared+1;
    update public.atlas_search_usage set attempts=shared where period=m and subject='pool';
    insert into public.atlas_search_usage(period,subject,attempts)
      values(m,member_id::text,personal)
      on conflict(period,subject) do update set attempts=excluded.attempts;
    result:='reserved';
  else result:='ready';
  end if;
  return jsonb_build_object('status',result,'remaining',5-personal,'poolEmpty',shared>=900,
                            'reset',(m+interval '1 month')::date);
end;
$$;
revoke all on function public.atlas_people_quota(uuid,boolean) from public,anon,authenticated;
grant execute on function public.atlas_people_quota(uuid,boolean) to service_role;
notify pgrst,'reload schema';
