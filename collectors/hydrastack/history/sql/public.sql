-- Only aggregate data for these two employers with existing public research.
create function public.atlas_listing_trends_v53()
returns table(employer text, days int, as_of timestamptz, since timestamptz,
 new_ids int, disappeared int, net int, analyst_ids int, comparisons int,
 covered boolean, prior_new_ids int)
language sql stable security definer set search_path='' as $$
 select c.name::text,w.days,w.as_of,w.since,w.new_ids,w.missing,w.net,w.new_analysts,w.comparisons,
 w.covered,case when w.covered and p.ok then p.firsts end
 from atlas_metrics.windows w join public.companies c on c.id=w.company_id
 left join lateral (
  select sum(s.first_observed)::int firsts,
   (min(s.prior_at)<=w.as_of-make_interval(days=>2*w.days)+interval '6 hours'
    and max(s.checked)>=w.as_of-make_interval(days=>w.days)-interval '6 hours'
    and max(s.checked-s.prior_at)<=interval '6 hours') ok
  from atlas_metrics.scans s where s.company_id=w.company_id and s.source_type=w.source_type
   and s.prior_at>=w.as_of-make_interval(days=>2*w.days)
   and s.checked<=w.as_of-make_interval(days=>w.days)
 ) p on true
 where (c.name='Anduril Industries' and w.source_type='greenhouse')
 or (c.name='Experian' and w.source_type='smartrecruiters')
 order by 1,2
$$;
revoke all on function public.atlas_listing_trends_v53() from public;
grant execute on function public.atlas_listing_trends_v53() to anon,authenticated;
