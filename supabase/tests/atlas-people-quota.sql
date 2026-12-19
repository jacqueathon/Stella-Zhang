begin;
set local plpgsql.check_asserts=on;
do $test$
declare u uuid:=gen_random_uuid(); r uuid:=gen_random_uuid(); other_id uuid:=gen_random_uuid(); v jsonb;
  w date:=date_trunc('week',now() at time zone 'UTC')::date;
  m date:=date_trunc('month',now() at time zone 'UTC')::date;
begin
  insert into public.atlas_search_usage(period,subject,attempts) values
    (w-7,'week:'||u::text,5),(w,u::text,4),(m,'pool',10)
    on conflict (period,subject) do update set attempts=excluded.attempts;
  v:=public.atlas_people_attempt(u,'quota',r);
  assert v->>'remaining'='5';
  assert (v->>'reset')::date=w+7 and extract(isodow from w)=1;
  assert (v->>'poolReset')::date=(m+interval '1 month')::date;
  perform public.atlas_people_attempt(u,'start',r);
  assert public.atlas_people_attempt(u,'start',other_id)->>'status'='busy';
  assert public.atlas_people_quota(u,true)->>'status'='busy';
  assert public.atlas_people_attempt(u,'success',other_id)->>'status'='stale';
  assert public.atlas_people_attempt(u,'release',r)->>'remaining'='5';
  assert public.atlas_people_attempt(u,'success',r)->>'status'='stale';
  for i in 1..5 loop
    r:=gen_random_uuid();
    assert public.atlas_people_attempt(u,'start',r)->>'status'='reserved';
    assert public.atlas_people_attempt(u,'success',r)->>'remaining'=(5-i)::text;
    assert public.atlas_people_attempt(u,'success',r)->>'status'='stale';
  end loop;
  assert public.atlas_people_attempt(u,'start',r)->>'status'='personal';
  assert public.atlas_people_quota(u,false)->>'remaining'='0';
  assert public.atlas_people_quota(other_id,false)->>'remaining'='5';
  assert (select attempts=16 from public.atlas_search_usage where subject='pool' and period=m);
  assert (select attempts=4 from public.atlas_search_usage where subject=u::text and period=w);
  update public.atlas_search_usage set attempts=900 where subject='pool' and period=m;
  assert public.atlas_people_attempt(other_id,'start',r)->>'status'='pool';
end;
$test$;
select true as ok; rollback;
