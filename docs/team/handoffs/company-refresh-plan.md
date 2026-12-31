# Company report refresh plan

Shaun (xzacutionar), Version 192 on `xzacutionar/company-refresh-plan`. The pull request records the checkpoint.

The existing daily GitHub Actions run Python to collect employer data and prepare private research, financial records and timelines. The review tools below use Python's standard library and read-only SQL. They do not call a model, change a schedule, write to the database or publish a draft. Keep the company pipeline independent of the job analysis workers.

## When to review

Use UTC calendar days from the last approved edition's report date. If the current evidence revision differs, the next review is due after seven days. Otherwise it is due after fourteen days. A change after the seventh day makes the employer due at the next check. Listing counts alone do not reset the clock. A change to the interpretation of the hiring data can change the evidence revision.

Use a new snapshot at each check. If either revision, the edition date or a fresh input is unavailable, investigate the blocked row. An employer without a first edition needs an initial editorial review outside this process. The directory can still list an employer whose report is on hold.

## Run privately

1. In an authorised read-only session, run `ops/company-refresh/snapshot.sql`. Export the result as a JSON array outside the checkout, in a private directory. Keep credentials out of exported files.
2. From `ops/company-refresh`, run `python3 -B planner.py /private/snapshot.json`. To simulate a planning day, append `--as-of YYYY-MM-DD`. Simulations only change the date comparison. They cannot certify fresh evidence on a future date.
3. For a real review, run `draft_inputs.sql` the same day in the authorised session. Export the due rows privately. Run `python3 -B queue_drafts.py /private/inputs.json > /private/drafts.json`. On Windows use the local Python 3 executable and a private local path. Check the exit code before using any output. An empty array means there is nothing to prepare. Reconcile the due employers against a fresh plan if the results differ.
4. The command checks UTC capture date, the 36-hour listings window, reconciled counts, employer attribution on updates and dated source links. It filters out evidence older than 730 days. A malformed due record stops the batch. The output includes listings and source references only for review. Keep the original revision mapping with the private input for the final comparison. Never commit exports, prompts, drafts or operator SQL containing private data.

## Check publication separately

Run `ops/company-refresh/check_coverage.sql` in an authorised database session to exercise the signed-in directory and every exact-name report. The test uses a synthetic identity for the duration of a read-only transaction. It returns aggregate counts and missing employer names only. Compare both counts with the expected roster. A blank report in the directory needs investigation immediately, even before the next routine review date.

For an unavailable report, check company identity, listing freshness, evidence changes and chart sources. Review each cited source and separate dated facts from possible explanations. Listing counts alone cannot establish hires, expansion, intent or compensation. Exclude unsupported explanations. Preserve the original report date when restoring an unchanged edition. For a revised edition, reconcile the counts at the new analysis date.

Before release, recheck the employer, website, evidence revision, dates, source passages, listing counts and any financial series. The existing [editorial review](hydra-editorial-v25.md) and [V3.0 release checks](hydra-rollout-v30.md) still apply. Never rerun the initial rollout insert. A draft or an elapsed deadline cannot release a held report. The website will continue to withhold changed evidence until a separate authorised review and publication.

## Validation

Run `python3 -B -m unittest discover -p 'test_*.py' -v` from `ops/company-refresh`. Ten offline tests cover both intervals, missing or stale inputs, UTC boundaries, source checks and the draft-only output. All three operator queries were checked read-only. A dry run on the 29 December 2026 editions projected 11 due on 5 January and 85 more on 12 January 2027 if revisions remain the same. Recalculate from fresh inputs before any run.
