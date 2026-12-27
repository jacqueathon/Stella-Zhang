-- Read-only. Export the single JSON result as a UTF-8 JSON object.
with clock as (
  select (now() at time zone 'America/Los_Angeles')::date as today
), days as (
  select today-n as dt from clock, (values (1),(8)) x(n)
), samples as (
  select j.company_id, d.dt, count(distinct s.job_id) as n
  from days d join public.job_snapshots s on s.is_active
    and s.observed_at >= (d.dt::timestamp at time zone 'America/Los_Angeles')
    and s.observed_at < ((d.dt+1)::timestamp at time zone 'America/Los_Angeles')
  join public.jobs j on j.id=s.job_id group by 1,2
), roles as (
  select j.company_id, left(trim(l.title),160) as title, count(distinct l.id) as n
  from career_feed.listings l join public.jobs j on j.id=l.id group by 1,2
), records as (
  select c.name,
    (select count(*) from roles where company_id=c.id and length(title)>0) as distinct_titles,
    coalesce((select sum(n) from roles where company_id=c.id),0) as listings,
    array(select title from roles where company_id=c.id and length(title)>0
      order by (c.name='SpaceX' and title ilike '%starlink%') desc,n desc,title limit 4) as titles,
    array(select json_build_array(dt,n) from samples where company_id=c.id order by dt) as days
  from public.companies c
)
select json_build_object('as_of',(select today from clock),
 'employers',json_agg(records order by name)) as packet from records;
