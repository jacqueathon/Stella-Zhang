# Task handoff: Fix six outdated tests

- Contributor / GitHub username: Mike Khant / mikekhant
- Task branch: mike/fix-stale-tests
- Latest main commit integrated: 24975d5
- Checkpoint label: Mike Version 2 - Update tests for the school picker and Employer site link
- Checkpoint commit: see pull request/session message
- Pull request: not opened yet
- Status: local only

## Goal
`node --test tests/*.test.mjs` failed 6 of 148 tests on `main` (24975d5). The site itself was fine; the tests had fallen behind two merged changes.

## Completed
- `tests/account-entry.test.mjs`: the test harness runs `dist/account/account.mjs` with its imports stripped. The account page now imports `installSchoolPicker` (and `newsroomEnabled`), which the harness did not supply, so five tests threw `installSchoolPicker is not defined`. The harness now passes inert stand-ins for both.
- `tests/job-network.test.mjs`: the job card link was renamed from "View job ↗" to "Employer site ↗" in Shaun Version 44. The test now looks for the current label.

No application code changed.

## Validation
- `node --test tests/*.test.mjs`: 148 tests, 148 pass, 0 fail (was 142 pass, 6 fail).

## Remaining work
None. The collector tests under `collectors/hydrastack` were not run here because their packages could not be installed in this workspace.

## Conflicts or questions
None.

## Local work
None.
