-- Public browsing only. No grants on the private schema, tables or account RPCs.
create function public.hissy_openings(keywords text default '', place text default '',
    company text default '', page_number integer default 1)
returns jsonb language sql stable security definer set search_path = '' as $$
  with listings as materialized (
    select id, employer, domain, title, location, discovered, observed,
      case when url ~ '^https://[^?#]+[?]gh_jid=[0-9]+$' then url
           else split_part(split_part(url, '?', 1), '#', 1) end as url
    from career_feed.listings
  ), matches as materialized (
    select * from listings l
    where (coalesce(company,'')='' or l.employer=left(company,160))
      and (coalesce(keywords,'')='' or strpos(lower(l.title||' '||l.employer),lower(left(trim(keywords),100)))>0)
      and (coalesce(place,'')='' or strpos(lower(coalesce(l.location,'')),lower(left(trim(place),80)))>0)
  ), batch as (
    select * from matches order by discovered desc nulls last, id
    limit 20 offset ((greatest(1,least(page_number,100000))-1)*20)
  ), counts as (
    select employer, count(*) as n from matches group by employer
  ), latest as (select max(observed) as stamp from listings),
  days as (
    select (discovered at time zone 'UTC')::date as d, count(*) as n
    from matches, latest
    where discovered >= (date_trunc('day',stamp at time zone 'UTC') at time zone 'UTC') - interval '13 days'
      and discovered <= stamp
    group by 1
  )
  select jsonb_build_object(
    'updated', (select stamp from latest),
    'total', (select count(*) from matches),
    'employers', (select coalesce(jsonb_agg(jsonb_build_array(employer,n) order by n desc, employer),'[]') from counts),
    'days', (select coalesce(jsonb_agg(jsonb_build_array(d,n) order by d),'[]') from days),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object(
      'employer',b.employer,'domain',b.domain,'title',b.title,'location',b.location,
      'url',b.url,'discovered',b.discovered,'observed',b.observed)
      order by b.discovered desc nulls last,b.id),'[]') from batch b)
  )
$$;
revoke all on function public.hissy_openings(text,text,text,integer) from public, anon, authenticated;
grant execute on function public.hissy_openings(text,text,text,integer) to anon;
notify pgrst, 'reload schema';
