-- Keep the original Explore jobs API available for unfiltered and older clients.
-- Only positive petition approvals qualify. Filter before counting or pagination.
CREATE FUNCTION public.explore_h1b_jobs(h1b text, keywords text DEFAULT ''::text, place text DEFAULT ''::text, company text DEFAULT ''::text, page_number integer DEFAULT 1)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY INVOKER
 SET search_path TO ''
AS $function$
  with eligible as materialized (
    select distinct h.employer from public.atlas_h1b_summary() h
    where (h1b = 'new' and h.new_employment > 0)
       or (h1b = 'any' and h.approvals > 0)
  ), listings as materialized (
    select l.* from career_feed.listings l join eligible e on e.employer = l.employer
  ),
  matches as materialized (
    select * from listings l
    where strpos(lower(l.title || ' ' || l.employer),lower(left(trim(coalesce(keywords,'')),100))) > 0
      and strpos(lower(coalesce(l.location,'')),lower(left(trim(coalesce(place,'')),80))) > 0
      and (coalesce(company,'') = '' or l.employer = company)
  ), batch as (
    select * from matches order by discovered desc nulls last, id
    limit 20 offset ((greatest(1,least(page_number,100000))-1)*20)
  )
  select jsonb_build_object(
    'total', (select count(*) from matches),
    'updated', (select max(observed) from listings),
    'employers', (select coalesce(jsonb_agg(distinct employer order by employer),'[]') from listings),
    'rows', (select coalesce(jsonb_agg(b order by discovered desc nulls last,id),'[]') from batch b)
  )
$function$;
revoke all on function public.explore_h1b_jobs(text,text,text,text,integer) from public,anon,authenticated;
grant execute on function public.explore_h1b_jobs(text,text,text,text,integer) to authenticated;
