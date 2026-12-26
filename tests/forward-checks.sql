-- Run in a transaction and roll back. No writes to production workers or job feeds.
do $$
begin
 if has_function_privilege('anon','public.hs_forward_tracker_v1()','execute')
   or has_function_privilege('authenticated','hs_forward.capture()','execute')
   or has_table_privilege('authenticated','hs_forward.snapshots','select')
   then raise exception 'Unexpected grants';end if;
 begin
   perform public.hs_forward_tracker_v1();
   raise exception 'Unexpected anonymous access';
 exception when insufficient_privilege then null;
 end;
end $$;
