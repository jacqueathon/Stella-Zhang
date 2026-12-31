# Progress search and dashboard test cleanup

Garry (@garrychilton) · `garry/finish-workspace-cleanup` · Garry Version 29 · based on main `abf92b589e508cac4453e5cd7194e1ecd9736645`. See the PR or session message for the commit and publication status.

## Changes
- Count Progress results once per update. Keep matching cards when narrowing a search and redraw for empty results and partially loaded columns.
- Remove repeated Jobs styles. Reuse `launchBrowser` and `serveDashboard` with GET-only local files, a role history stub and a separate anonymous Hissy report mock. Wait for the requested screen in the Jobs and demo tests.
- Application +13 / −23 (net −10), tests +20 / −35 (net −15), documentation +19 / −0 (net +19). No other files, binaries, new dependencies or services.
- Built app JavaScript and Jobs CSS total 174,822 → 174,731 bytes gzipped separately. The account bundle is unchanged.

## Verification
- `node --test --test-concurrency=4 tests/*.test.mjs` passed 672 tests. Ran `node scripts/build-pdf.mjs`, `node scripts/build-account.mjs` and `node scripts/build-web.mjs`. Use the fixture origin `https://insights.test` for the account build or keep the default relative configuration when testing Company Insights.
- Ran the company-insights, progress-board, job-journey, journey-demo, connected-role, planner, hissy-release, network-journey and synthetic browser scripts in `tests/account` with offline Chrome before building the web bundles. Both original navigation races reproduced on main.
- All 108 screenshot pairs matched across both themes at six widths. Focus, counts and board heights matched during repeated searches at 390 and 1440 px. Local timings vary.

## Integration and next steps
- Builds on #236 and #240–243, #245–248. Retains the newer report data, forecast assertions and shared navigation. Tested with #173 `1ac38eb` and #221 `47fad12` together in both orders.
- #172 `4ae5a6b`, its child #174 `c780dc8`, #222 `26f8ba3` and #244 `887fe74` already conflict with main. Conflict sections matched with and without this change. The demo wait also passed on an isolated copy of #244.
- Retest blocked branches when their owners reconcile them. No migration or local-only files required. Checks used synthetic accounts and emulated viewports.
