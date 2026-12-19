begin; 
do $test$
declare u uuid:=gen_random_uuid(); r uuid:=gen_random_uuid(); other_id uuid:=gen_random_uuid(); v jsonb;
begin
  perform public.atlas_people_attempt(u,'start',r);
  assert public.atlas_people_attempt(u,'start',other_id)->>'status'='busy';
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
  update public.atlas_search_usage set attempts=900 where subject='pool';
  assert public.atlas_people_attempt(other_id,'start',r)->>'status'='pool';
end;
$test$;
select true as ok; rollback;
