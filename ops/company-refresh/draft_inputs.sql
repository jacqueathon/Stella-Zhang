-- Optional read for a local review only. Export outside the repository.
-- Re-read on each planning day. Do not submit a stored snapshot again.
with released as (
  select company_id, employer, edition, revision from hydra_intel.edition_v30
  union all
  select company_id, employer, edition, revision from hydra_intel.rollout_v30
), snapshot as (
  select r.company_id, r.employer,
         ((r.edition->>'as_of')::timestamptz at time zone 'UTC')::date as edition_date,
         r.revision as approved_revision, b.revision, b.draft,
         (now() at time zone 'UTC')::date as captured_on
  from released r
  join hydra_intel.review_input_v25 b using (company_id,employer)
  where b.draft->'fresh'='true'::jsonb
)
select employer,edition_date,approved_revision,revision,true as fresh,captured_on,
       draft->>'hiring_at' as hiring_at,draft->'openings' as openings,
       draft->'departments' as departments,
       draft->'updates' as updates, draft->'timeline' as timeline
from snapshot
where nullif(trim(approved_revision),'') is not null
  and nullif(trim(revision),'') is not null
  and captured_on >= edition_date + case when approved_revision=revision then 14 else 7 end
order by employer;
