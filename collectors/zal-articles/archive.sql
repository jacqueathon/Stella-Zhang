-- Additive service-only interface. No changes to existing queues or worker permissions.
create or replace function public.zal_newsroom(req jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  item jsonb;
  inserted int:=0;
  n int;
  allowance int;
begin
  if req->>'op'='inventory' then
    return (select jsonb_agg(jsonb_build_object('name',c.name,'urls',coalesce(a.urls,'[]'::jsonb)))
      from public.companies c left join (
        select company_id,jsonb_agg(url order by id desc) urls from atlas_articles.sources group by company_id
      ) a on a.company_id=c.id);
  end if;
  if req->>'op' is distinct from 'append' or jsonb_typeof(req->'items') is distinct from 'array'
     or jsonb_array_length(req->'items')>10 or octet_length(req::text)>900000 then
    raise exception 'invalid batch';
  end if;
  perform pg_advisory_xact_lock(hashtext('zal_newsroom_daily'));
  if pg_database_size(current_database())>=400000000 then raise exception 'archive capacity guard';end if;
  select 96-count(*) into allowance from atlas_articles.sources
    where collected>=date_trunc('day',now(),'UTC');
  for item in select value from jsonb_array_elements(req->'items') loop
    exit when inserted>=allowance;
    if length(item->>'title') not between 12 and 450 or length(item->>'url')>650
       or (item->>'published')::date not between date '2024-01-01' and (now() at time zone 'UTC')::date
       or item->>'sha' is distinct from encode(extensions.digest(item->>'body','sha256'),'hex')
       then raise exception 'invalid source';end if;
    insert into atlas_articles.sources(company_id,url,title,published,body,sha)
    select id,item->>'url',item->>'title',(item->>'published')::date,item->>'body',item->>'sha'
    from public.companies where name=item->>'name'
    on conflict do nothing;
    get diagnostics n=row_count;
    inserted:=inserted+n;
  end loop;
  return jsonb_build_object('inserted',inserted,'remaining',greatest(0,allowance-inserted));
end $$;
revoke all on function public.zal_newsroom(jsonb) from public,anon,authenticated;
grant execute on function public.zal_newsroom(jsonb) to service_role;
notify pgrst,'reload schema';
