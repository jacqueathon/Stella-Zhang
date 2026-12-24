create or replace function public.sync_career_progress(p_owner uuid, p_expected bigint default null, p_progress jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  uid uuid := auth.uid();
  snap career_progress.snapshots;
begin
  if uid is null or uid is distinct from p_owner then
    raise exception 'Account changed' using errcode='42501';
  end if;
  if p_progress is null and p_expected is null then
    select * into snap from career_progress.snapshots where owner_id=uid;
    return jsonb_build_object('revision',coalesce(snap.revision,0),'progress',snap.payload);
  end if;
  if p_expected is null or p_expected<0 or p_progress is null
    or jsonb_typeof(p_progress) is distinct from 'object'
    or p_progress - array['leads','tasks','meetings','drafts','contacts','customEvents'] <> '{}'::jsonb
    or jsonb_typeof(p_progress->'leads') is distinct from 'object'
    or jsonb_typeof(p_progress->'tasks') is distinct from 'array'
    or jsonb_typeof(p_progress->'meetings') is distinct from 'array'
    or (p_progress ? 'contacts' and jsonb_typeof(p_progress->'contacts') is distinct from 'array')
    or (p_progress ? 'customEvents' and jsonb_typeof(p_progress->'customEvents') is distinct from 'array')
    or jsonb_typeof(p_progress->'drafts') is distinct from 'object' then
    raise exception 'Invalid progress';
  end if;
  if p_expected=0 then
    insert into career_progress.snapshots(owner_id,revision,payload) values(uid,1,p_progress)
      on conflict do nothing returning * into snap;
  else
    update career_progress.snapshots set payload=p_progress,revision=revision+1,updated_at=now()
      where owner_id=uid and revision=p_expected returning * into snap;
  end if;
  if not found then return '{"conflict":true}'::jsonb; end if;
  return jsonb_build_object('revision',snap.revision);
end $$;
revoke all on function public.sync_career_progress(uuid,bigint,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.sync_career_progress(uuid,bigint,jsonb) to authenticated;
notify pgrst,'reload schema';
