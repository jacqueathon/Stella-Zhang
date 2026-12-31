-- Only released employer names. No individual adverts, follows, contacts or profiles.
create function career_feed.hissy_radar_totals(p_employer text)
returns jsonb language sql stable security definer set search_path = '' as $$
with bounds as (
 select (now() at time zone 'America/Los_Angeles')::date - 1 as latest
 where auth.uid() is null and current_setting('role')='anon'
 and length(p_employer) between 1 and 160
), company as materialized (
 select min(c.id::text)::uuid id from public.companies c cross join bounds where c.name=p_employer
 and exists(select 1 from public.hissy_company_reports(null) r where r->>'employer'=p_employer)
 having count(*)=1
), counts as (
 select d.dt,count(distinct s.job_id) n
 from bounds b cross join lateral (values(b.latest),(b.latest-7)) d(dt)
 cross join company c join public.jobs j on j.company_id=c.id
 join public.job_snapshots s on s.job_id=j.id and s.is_active
 and s.observed_at>=d.dt::timestamp at time zone 'America/Los_Angeles'
 and s.observed_at<(d.dt+1)::timestamp at time zone 'America/Los_Angeles'
 group by d.dt
), archive as (
 select a.calculated,a.seasonal->'quarters' q from career_feed.atlas_activity a
 where a.employer=p_employer and a.calculated between now()-interval '48 hours' and now()
   and a.seasonal->'year'='2027'::jsonb and jsonb_typeof(a.seasonal->'quarters')='object'
 order by a.calculated desc limit 1
), periods as (
 select k::integer quarter,p->0 yr,p->1 n
 from archive cross join lateral jsonb_each(q) t(k,v)
 cross join lateral jsonb_array_elements(case when jsonb_typeof(v->'periods')='array' then v->'periods' else '[]' end) x(p)
 where k in ('1','2','3','4') and v->>'kind'='sample'
   and p->0=to_jsonb(case when k='4' then 2025 else 2026 end)
   and jsonb_typeof(p->1)='number' and p->>1 ~ '^[1-9][0-9]{0,6}$'
)
select jsonb_build_object('employer',p_employer,
 'days',coalesce((select jsonb_agg(jsonb_build_array(dt,n) order by dt) from counts),'[]'),
 'calculated',(select calculated from archive),
 'quarters',coalesce((select jsonb_agg(jsonb_build_array(yr,quarter,n) order by yr,quarter) from periods),'[]'),
 'h1b',coalesce((select jsonb_agg(jsonb_build_object('employer',h.employer,'fy',h.fy,
   'approvals',h.approvals,'new_employment',h.new_employment) order by h.fy)
   from public.atlas_h1b_summary() h where h.employer=p_employer),'[]'))
from company
$$;
revoke all on function career_feed.hissy_radar_totals(text) from public,anon,authenticated;
grant execute on function career_feed.hissy_radar_totals(text) to anon;

create function public.hissy_radar_totals(p_employer text)
returns jsonb language sql stable security invoker set search_path = ''
return career_feed.hissy_radar_totals(p_employer);
revoke all on function public.hissy_radar_totals(text) from public,anon,authenticated;
grant execute on function public.hissy_radar_totals(text) to anon;
notify pgrst, 'reload schema';
