# Shaun Version 108 - Targeted recovery and cohort estimates

Branch xzacutionar/targeted-hiring-history based on ebdb5f7. See the PR for the final SHA.
Migration 20261226200846 has already run on HydraStack. Do not replay it.
Only the private recovery schema receives writes. All baseline archives, scores, sealed issues, AI queues and matching remain independent. On rollback pause this workflow and revert the UI. Retain all evidence.

## Operation

After merge open Historical collection → Targeted recovery and hiring waves in the operator console. The authenticated status RPC checks the existing reader list. Reopening after a dashboard refresh reads current data. No automatically published scores. The service role can request a plan and append snapshots through dedicated RPCs. No raw archive access for dashboard users.

GitHub Actions → HydraStack targeted historical recovery runs at 13:26 UTC daily on main. Reuse hydrastack-collector secrets. A manual dispatch previews unless Save is checked. Preview fetches candidates before regional and duplicate checks. Set HS_RECOVERY_PAUSED=true to pause this workflow alone. Review Actions failures and recent attempts. A failed download delays the slot for seven days, at most three recorded failures. Throttling pauses new retrieval for 24 hours. Storage guard at 325,000,000 bytes. Credential or infrastructure failures can precede logging.

Select a mid-month archive snapshot for a missing quarter. Prioritise the last four complete Pacific quarters and employers one quarter from production coverage. Each scan checks the entire priority list. Only two SimplifyJobs public metadata feeds are fetched directly. GitHub repository ID 266417772 survives internship year renames. Verify the most recent source revision on or before the cutoff, then use each listing's posting date. No raw files or private keys in artifacts. The database checks canonical employer aliases, regional cities, IDs, dates and URLs. Repeated source IDs are ignored. Link and same-day title matching can collapse distinct vacancies. First-seen dates, news, funding, web captures, sponsorship and licensed aggregate data cannot fill a vacancy gap. Existing vault sources including public datasets and employer boards contribute through read-only views. Review provider rights before wider distribution.

## Interpretation

Twenty completed quarters, including missing cells. The first projection covers the current incomplete quarter, followed by three future quarters. Title signals for internships and graduate schemes take precedence over professional role rules. Overall includes all validated local roles. Sparse archives can miss short-lived postings. A blank quarter is unknown. A production count of four only measures coverage.

For each target season compare consecutive positive observations. A research wave requires five adverts and a 25% rise. Require four most recent quarters, a comparable seasonal pair and five other employers with pairs. Peer estimate = (1 + sum of peer rates) / (peer count + 2). Company estimate = (company hits + 2 × peer estimate) / (company pairs + 2). This is an exploratory seasonal rate with no lead-time calibration. The production definition also requires greater volume and role breadth. Never feed these percentages into the production ledger without separate validation.

## Verification

Run node --test tests/targeted-recovery.test.mjs and python3 -m unittest test_recover from collectors/hydrastack/recovery (Node command from repository root). Run tests/targeted-recovery.sql on a fresh migrated test database only. Test the authenticated reader separately. Initial five real snapshots returned 402 candidate occurrences and zero new local IDs. No gain should be inferred from scan counts. Compare activity after merge. At launch the 28 employers had 104 populated employer-quarters with 1,367 distinct local adverts. Validate the first scheduled run and signed-in rendering after merge.
