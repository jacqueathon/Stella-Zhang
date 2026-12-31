-- Operator check only. No real account, session token or user data is required.
begin read only;
set local statement_timeout = '15s';
set local role authenticated;
set local request.jwt.claims =
  '{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000001","is_anonymous":false}';

with directory as materialized (
  select d->>'employer' as employer
  from public.hydra_intel_brief_v30(null) d
), results as materialized (
  select d.employer, count(doc) = 1 and bool_and(
    doc->>'employer' = d.employer and doc#>>'{edition,employer}' = d.employer
    and doc#>>'{edition,as_of}' is not null
    and jsonb_array_length(doc#>'{edition,facts}') > 0
  ) as available
  from directory d
  left join lateral public.hydra_intel_brief_v30(d.employer) doc on true
  group by d.employer
)
select (select count(*) from directory) as listed,
       count(*) as distinct_employers,
       count(*) filter (where available) as available,
       coalesce(array_agg(employer order by employer)
         filter (where available is not true), '{}'::text[]) as missing
from results;
rollback;
