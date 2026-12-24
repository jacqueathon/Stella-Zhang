-- Disposable local database, after local-auth-fixture.sql and the migration.
begin;
insert into auth.users values ('10000000-0000-0000-0000-000000000001'), ('10000000-0000-0000-0000-000000000002');
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000001';
do $$
declare a uuid:=auth.uid(); b uuid:='10000000-0000-0000-0000-000000000002';
p jsonb:='{"leads":{},"tasks":[],"meetings":[],"drafts":{}}';
begin
 assert public.sync_career_progress(a)->>'revision'='0';
 assert public.sync_career_progress(a,0,p)->>'revision'='1';
 assert public.sync_career_progress(a,0,p)->>'conflict'='true';
 assert public.sync_career_progress(a,1,p)->>'revision'='2';
 assert public.sync_career_progress(a,1,p)->>'conflict'='true';
 assert public.sync_career_progress(a)->'progress'=p;
 begin perform public.sync_career_progress(b); raise exception 'read leaked'; exception when insufficient_privilege then null; end;
 begin perform public.sync_career_progress(b,0,p); raise exception 'write leaked'; exception when insufficient_privilege then null; end;
 begin perform 1 from career_progress.snapshots; raise exception 'direct access'; exception when insufficient_privilege then null; end;
 assert not has_function_privilege('anon','public.sync_career_progress(uuid,bigint,jsonb)','execute');
end $$;
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000002';
do $$ begin assert public.sync_career_progress(auth.uid())->>'revision'='0'; end $$;
rollback;
