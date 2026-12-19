-- Same listings and permissions as Explore jobs. No profile fields are submitted.
create function public.atlas_role_titles(p_employer text)
returns jsonb language sql stable security invoker set search_path='' as $$
  select jsonb_build_object('observed',max(last_seen),'titles',coalesce(jsonb_agg(jsonb_build_array(title,n) order by title),'[]'::jsonb))
  from (
    select title,count(*) n,max(observed) last_seen
    from career_feed.listings
    where employer=p_employer
    group by title
  ) titles
$$;
revoke all on function public.atlas_role_titles(text) from public,anon;
grant execute on function public.atlas_role_titles(text) to authenticated;
