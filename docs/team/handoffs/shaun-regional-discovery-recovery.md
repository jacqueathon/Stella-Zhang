# Shaun Version 33 - Recover regional discovery after individual source failures

Branch shaun/regional-discovery-recovery based on f16709f. Checkpoint SHA in PR.

Scheduled run 50525635179 and its original-code retry refreshed the UCI, LA and Huntington Beach signals but failed before identifying the DOL release. The old logs cannot distinguish a network error from a missing link. Indeed returned no usable leads on the runner. LinkedIn indexing is separately disabled without a key.

The existing workflow invokes regional.cjs and regional.test.cjs. Bound retries to three attempts for transient public GET errors. Do not repeat denials, indexed searches or database writes. Log safe HTTP/curl codes and the DOL stage. Preserve robots checks. A single unavailable source raises a warning with a PARTIAL summary. Fail on write or database read problems, unexpected errors, oversized batches or no live employer sources. A current DOL release counts as a successful source check. Static UCI data and optional job references alone cannot turn a total outage green.

Ten regional tests passed. A live local preview found 135 UCI rows, 100 records per city, 200 FY2026 Q4 DOL records and 31 Indeed leads. Production dispatch requires reviewed main. After merge, run employer-discovery.yml on main with Save enabled and inspect the regional summary and Supabase dates. No schedule, schema, key or quota changes. Revert the checkpoint to undo.
