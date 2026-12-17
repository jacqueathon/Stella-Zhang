-- Requires the existing collector tables. Keep the base tables private.
create schema if not exists career_feed;
revoke all on schema career_feed from public, anon;
grant usage on schema career_feed to authenticated;

-- Narrow, owner-read projection. No description HTML, personal data or write grants.
create view career_feed.listings with (security_barrier=true) as
select j.id, j.title, j.location, c.name as employer,
  substring(lower(c.website) from '^https?://(?:www[.])?([a-z0-9.-]+)') as domain,
  regexp_replace(j.source_url, '^http:', 'https:') as url,
  j.first_seen_at as discovered, j.last_seen_at as observed
from public.jobs j join public.companies c on c.id = j.company_id
where j.is_active and j.last_seen_at is not null and j.title <> ''
  and j.source_url ~ '^https?://(boards[.]greenhouse[.]io|job-boards[.]greenhouse[.]io|jobs[.]lever[.]co|jobs[.]ashbyhq[.]com)/';
revoke all on career_feed.listings from public, anon, authenticated;
grant select on career_feed.listings to authenticated;

create function public.explore_jobs(keywords text default '', place text default '',
  company text default '', page_number integer default 1)
returns jsonb language sql stable security invoker set search_path = '' as $$
  with listings as materialized (select * from career_feed.listings),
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
$$;
revoke all on function public.explore_jobs(text,text,text,integer) from public, anon;
grant execute on function public.explore_jobs(text,text,text,integer) to authenticated;
notify pgrst, 'reload schema';
