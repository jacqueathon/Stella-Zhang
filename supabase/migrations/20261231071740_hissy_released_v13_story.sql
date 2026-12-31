-- Read the current, reviewed, role-only V13 release. Never read a candidate's
-- fit, a staged card, a prior revision or any model or collector queue.
create function career_feed.hissy_released_story(p_url text, p_digest text)
returns jsonb language sql stable security definer set search_path = '' as $$
  with candidate as materialized (
    select j.id
    from public.jobs j
    cross join lateral (select url from career_feed.listings where id=j.id offset 0) l
    where current_setting('role')='anon' and (select auth.uid()) is null
      and length(p_url) between 12 and 2048 and p_digest ~ '^[0-9a-f]{64}$'
      and p_url ~ '^https://[^?#]+([?]gh_jid=[0-9]+)?$'
      and j.source_url in (p_url,'http://'||substr(p_url,9))
      and l.url=p_url
    limit 2
  )
  select case when d.id is null then jsonb_build_object('state','pending')
    else jsonb_build_object('state','ready','version',13,
      'context',d.context,'strategy',d.strategy,'question',d.question)
    end
  from candidate m
  join public.jobs j on j.id=m.id
  cross join lateral (
    select revision,description from career_feed.job_versions
    where job_id=m.id and raw_description=j.description order by revision desc limit 1
  ) v
  left join z11_private.role_release a on a.listing_id=m.id and a.reviewer like 'V13 %'
  left join lateral (
    select id,context,strategy,question from z11_private.live_cards
    where id=a.card_id and listing_id=m.id and revision=v.revision
      and description_sha256=p_digest and a.reviewed_at between staged_at and now()
    limit 1
  ) d on true
  where (select count(*) from candidate)=1
    and exists(select 1 from z11_private.settings where serving)
    and encode(sha256(convert_to(v.description,'UTF8')),'hex')=p_digest
$$;
revoke all on function career_feed.hissy_released_story(text,text) from public,anon,authenticated;
grant execute on function career_feed.hissy_released_story(text,text) to anon;

create function public.hissy_story(p_url text, p_digest text)
returns jsonb language sql stable security invoker set search_path = ''
return career_feed.hissy_released_story(p_url,p_digest);
revoke all on function public.hissy_story(text,text) from public,anon,authenticated;
grant execute on function public.hissy_story(text,text) to anon;
notify pgrst, 'reload schema';
