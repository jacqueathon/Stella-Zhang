create function public.hs_ops_backlog() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select from hs_ops_monitor.readers where user_id=auth.uid()) then
   raise exception 'Restricted' using errcode='42501';
 end if;
 return jsonb_build_object(
   'checked',now(),
   'intake',(select jsonb_build_object('new',count(*) filter(where reason='new_input'),
      'review',count(*) filter(where reason='review_equivalent')) from hs_guard.pending),
   'files',(select jsonb_build_object('pending',count(*) filter(where state='pending'),
      'done',count(*) filter(where state='done'),'total',count(*)) from atlas_top.files),
   'targets',(select jsonb_agg(jsonb_build_object('name',name,'dated',dated,
     'quarters',sampled_quarters) order by name) from atlas_top.coverage),
   'outlook',public.atlas_top_outlook_v1()
 );
end $$;
revoke all on function public.hs_ops_backlog() from public,anon,authenticated,service_role;
grant execute on function public.hs_ops_backlog() to authenticated;
notify pgrst,'reload schema';
