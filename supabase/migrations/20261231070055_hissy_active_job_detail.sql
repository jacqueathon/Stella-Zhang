-- Only an active listing from the existing public feed can supply a description.
-- Never send the raw source, internal IDs, worker output or profile data.
create function career_feed.hissy_public_job(p_url text)
returns jsonb language sql stable security definer set search_path = '' as $$
  with matches as materialized (
    select l.id,l.employer,l.title,l.domain,l.location,l.discovered,l.observed
    from career_feed.listings l
    where (select auth.uid()) is null and current_setting('role')='anon'
      and length(p_url) between 12 and 2048
      and (case when l.url ~ '^https://[^?#]+[?]gh_jid=[0-9]+$' then l.url
                else split_part(split_part(l.url, '?', 1), '#', 1) end)=p_url
    limit 2
  )
  select jsonb_build_object('employer',m.employer,'title',m.title,'domain',m.domain,
    'location',m.location,'discovered',m.discovered,'observed',m.observed,'url',p_url,
    'description',(select v.description from career_feed.job_versions v
      where v.job_id=m.id and v.raw_description=j.description order by v.revision desc limit 1))
  from matches m join public.jobs j on j.id=m.id
  where (select count(*) from matches)=1
$$;
revoke all on function career_feed.hissy_public_job(text) from public,anon,authenticated;
grant execute on function career_feed.hissy_public_job(text) to anon;

-- Bind the helper at definition time. No schema or table grants are needed.
create function public.hissy_job(p_url text)
returns jsonb language sql stable security invoker set search_path = ''
return career_feed.hissy_public_job(p_url);
revoke all on function public.hissy_job(text) from public,anon,authenticated;
grant execute on function public.hissy_job(text) to anon;
notify pgrst, 'reload schema';
