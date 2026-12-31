-- Operator-only read. Export this result as a private JSON array outside the repository.
-- No company records, candidate data or approvals are created or updated.
with released as (
  select company_id,employer,edition,revision from hydra_intel.edition_v30
  union all
  select company_id,employer,edition,revision from hydra_intel.rollout_v30
)
select r.employer,
       ((r.edition->>'as_of')::timestamptz at time zone 'UTC')::date as edition_date,
       r.revision as approved_revision,
       b.revision,
       coalesce(b.draft->'fresh'='true'::jsonb,false) as fresh
from released r
left join hydra_intel.review_input_v25 b using (company_id,employer)
order by r.employer;
