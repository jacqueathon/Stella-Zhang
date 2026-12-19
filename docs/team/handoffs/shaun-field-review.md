# Worker V2.4 field validation

Shaun Version 31, shaun/field-review from 80ffd2e. The PR records the checkpoint SHA.
The two migrations have already been installed on the shared database. For a separate environment with the V2.3 worker, apply supabase/job-fields-v24.sql followed by supabase/job-fields-v24-ranges.sql. Run supabase/test-job-fields-v24.sql in a rollback-only transaction. Backfill as the database operator with the first query below. Repeating the backfill leaves existing projections intact.

~~~sql
select hs_worker23.recover_fields(revision) from hs_worker23.work where mode='live' and state='review';
select w.state, count(*) receipts, count(f.revision) with_recovered_fields
from hs_worker23.work w left join hs_worker23.field_results f using(revision)
where w.mode='live' group by 1;
~~~

The Windows V2.3.1 worker still emits review receipts. A private post-review trigger stores a separate projection. It keeps the source and original holds intact, and does not spend additional inference budget. A review receipt can now have publishable fields. Existing fully published and preview flows are unchanged. The authenticated job-detail function uses a projection only for a current held revision with no active lease or full analysis. The source description always remains available. The original keyword fields are excluded on recovered jobs to avoid reintroducing unsupported extracted values. Candidate phrases are exact text, not adjudicated hiring claims. The site labels pending fields and separates export requirements from sponsorship after merge.

If recovery is deferred, inspect the warning and rerun the backfill query. For a rollback restore the previous explore_job_detail function from the pre-migration definition and disable v24_live_review. Retain private results and raw receipts. Do not clear review leases or requeue reviewed jobs in bulk.
