# Progress search and dashboard test cleanup

Garry (@garrychilton) · `garry/finish-workspace-cleanup` · Garry Version 28 · based on main `c8c03f7dc0020b151dde92c8eb2ef84ac6f0f2d8`. Local checkpoint at writing. See the PR or session handoff for the commit and publication status.

## Changes
- Count results once per Progress update. Keep the full redraw for empty results and deferred columns, and retain matching cards on narrower searches.
- Remove repeated Jobs selectors. Reuse `launchBrowser` and `serveDashboard` for Company Insights with local GET requests and a role history stub. Wait for the correct screen in Jobs and demo tests.
- Application +13 / −23 (net −10), tests +10 / −25 (net −15), documentation +19 / −0 (net +19). No other files, binaries, new dependencies or services.
- Built app JavaScript and Jobs CSS total 169,537 → 169,455 bytes when gzipped separately. The account bundle is unchanged.

## Checks
- `node --test --test-concurrency=4 tests/*.test.mjs` passed 635 tests. The PDF, account and web builds passed via `node scripts/build-{pdf,account,web}.mjs` run individually.
- Ran the job-journey, journey-demo, progress-board, company-insights, connected-role, planner and synthetic browser scripts in `tests/account` with offline Chrome. All passed. The two navigation races reproduced on main and both revised checks passed against that same app.
- All 108 screenshot pairs matched across both themes and six widths. Across 240 simulated search inputs per version and width, median script plus layout time was 1.3 → 1.2 ms at 390 px and 1.6 → 1.4 ms at 1440 px. Local timings vary.

## Integration and next steps
- Builds on #236 including #228, #229, #232, #233, #234 and #237–239. Keeps saved jobs, matching, search, task links and theme behavior. Tested with #173 `1ac38eb`, #221 `47fad12` and #240 `f9c32e5` together, including the shared demo test.
- #172 `4ae5a6b`, its child #174 `c780dc8` and #222 `26f8ba3` already conflict with main. Conflict hunks were identical with this change. Retest those branches after their owners reconcile them.
- Ready for review against main. No migration or local-only files required. Tests used fixtures, with no production accounts or physical phones.
