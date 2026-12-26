-- Retire job excerpt processing only. No task, review, manifest or source is deleted.
set local lock_timeout='1s';
do $disable$
declare r record; before_def text; changed text;
begin
 if exists(select from atlas_v7.tasks where revision is not null and state='leased')
 or exists(select from atlas_v8.tasks where revision is not null and state='leased') then raise exception 'Job lease in flight'; end if;
 for r in select * from (values
 ('public.atlas_v7(jsonb)','4a73de6f728a6ed13c2d79a13a389065'),
 ('public.atlas_v8(jsonb)','2ae2d0acd52e1cc240a5c541af863c47'),
 ('atlas_v7.refresh_queue()','28f8923888ba6e980419fdc755c1f298'),
 ('atlas_v8.refresh_queue()','eced102c8627128e64f460f329325785'),
 ('public.atlas83_recover(jsonb)','0a7f08cb3c06147c363364bcc71a87c5')
 ) a(signature,expected) loop
 before_def:=pg_get_functiondef(r.signature::regprocedure);
 if md5(before_def)<>r.expected then raise exception 'Unexpected worker revision %',r.signature; end if;
 if r.signature like '%refresh_queue%' then
   changed:=replace(before_def,'select * from candidates order by','select * from candidates where revision is null and version_id is not null order by');
 elsif r.signature like '%83_recover%' then
   changed:=replace(before_def,'from atlas83.work where state=''pending'' and',
     'from atlas83.work w9 where state=''pending'' and exists (select 1 from (select 7 q,id from atlas_v7.tasks where revision is null and version_id is not null union all select 8,id from atlas_v8.tasks where revision is null and version_id is not null) h9 where h9.q=w9.q and h9.id=w9.id) and');
 else
   changed:=replace(before_def,'where state=''ready'' and due<=now()', 'where state=''ready'' and revision is null and version_id is not null and due<=now()');
   changed:=replace(changed,'where device=d.fingerprint and state=''leased'' and due>now()', 'where device=d.fingerprint and state=''leased'' and revision is null and version_id is not null and due>now()');
 end if;
 if changed=before_def then raise exception 'No worker guard applied'; end if;
 execute changed;
 end loop;
 lock table z83_private.live in share row exclusive mode;
 if exists(select from z83_private.live where batch<>'jobs-20261226-b') then raise exception 'Live batch changed'; end if;
 perform z83_private.switch_batch(null);
end $disable$;