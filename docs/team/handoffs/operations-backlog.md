# Pending work on /operations/

Shaun Version 91 on xzacutionar/operations-backlog, updated to e1636a7 including #126. Checkpoint in PR.

Ready counts use the existing worker overview every 60 seconds. New job inputs and similar revisions are separate because hs_guard.pending excludes both queues. No work is claimed or queued. The new allowlisted read function returns aggregate counts, employer history coverage and the existing quarterly outlook. It has already been applied in production. No worker credentials, member data or operational snapshots are in this change.

Additional data is cached for five minutes while visible. Refresh clears the cache. The forecast matrix mirrors the Pacific rollover in dist/intel.mjs, honours reviewed public records and treats unconfirmed or stale data as unknown. Keep these rules in sync with future changes. Dated-posting counts describe atlas_top coverage only. They cannot establish the reason for a missing estimate. The file counter is separate from the number of missing employers.

Test with node --test tests/operations.test.mjs and node --check dist/operations/monitor.mjs. Checked owner reads, denied unauthorised callers, snapshot layout and filters at 390 and 1280 px. Verify live refresh after merge.
