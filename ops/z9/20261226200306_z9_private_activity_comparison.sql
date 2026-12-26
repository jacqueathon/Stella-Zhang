-- Aggregates for signed-in job briefs. Compare two complete Pacific calendar days,
-- one week apart. Missing observations are unknown, never a zero.
set local lock_timeout='1s';
create function public.z9_company_activity(p_employer text) returns jsonb
language sql stable security definer set search_path='' as $$
with bounds as (
 select (now() at time zone 'America/Los_Angeles')::date - 1 as latest
 where auth.uid() is not null and coalesce(auth.jwt()->>'is_anonymous','false')='false'
 and length(p_employer) between 1 and 200
), company as (
 select min(c.id::text)::uuid id from public.companies c where c.name=p_employer having count(*)=1
), counts as (
 select d.dt,count(distinct s.job_id) n
 from bounds b cross join lateral (values(b.latest),(b.latest-7)) d(dt)
 cross join company c join public.jobs j on j.company_id=c.id
 join public.job_snapshots s on s.job_id=j.id and s.is_active
 and s.observed_at>=d.dt::timestamp at time zone 'America/Los_Angeles'
 and s.observed_at<(d.dt+1)::timestamp at time zone 'America/Los_Angeles'
 group by d.dt
)
select jsonb_build_object('employer',p_employer,'days',jsonb_agg(jsonb_build_array(dt,n) order by dt))
from counts having count(*)>0
$$;
revoke all on function public.z9_company_activity(text) from public,anon,service_role;
grant execute on function public.z9_company_activity(text) to authenticated;