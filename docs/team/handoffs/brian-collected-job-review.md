# Explore jobs and interview preparation

Brian Uong (@Brian-Uong) · `brian/collected-job-review` · base `b30af59` · Brian Version 12 - Connect collected jobs to interview prep and preserve searches.

Follow-up checkpoint · Brian Version 13 - Improve dashboard navigation and mobile job review.

## What changed

- Open Job details in Explore jobs and choose Prepare for this role to compare the collected description with the current profile. The comparison uses the existing local model, the original allowlisted link and the listing's last observation. It makes no additional board or detail requests.
- Submitted filters and the page number stay in memory while switching dashboard tabs. Clear resets both. A reload, sign-out or account change discards them.
- A refresh reopens the same listings if they are still on the current page, fetching current descriptions. Failed refreshes keep existing results. Superseded requests are cancelled. Partial analysis data no longer hides a readable description.
- Four Jobs tabs use two columns on narrow screens. Live matches remains on demand and Explore jobs keeps its four-hour visible-tab refresh.
- Browse archive opens the dashboard's archived roles. Switching Jobs tabs keeps keyboard focus and selecting the active tab preserves unsent filters. Page navigation moves focus to the results status. Network tabs now align on phones and the account name truncates on very small screens.

## Verification

- `node --test tests/*.test.mjs` passed 116 tests.
- `node --test collectors/hydrastack/checkpoint.test.cjs collectors/hydrastack/intelligence.test.cjs` passed four tests after installing the collector and v52 dependencies from their lockfiles.
- `node tests/account/synthetic-browser.mjs` passed in Chrome at 1440×900 and 390×844. The local service simulated two result pages, detail retrieval, refresh failure, recovery, a role comparison and clearing filters.
- Also walked through the same flows at 320×640 and 768×1024, including keyboard tab changes, contact discovery, company research, task creation and the workspace return link.
- `python tests/account/browser.py` passed all scenarios on a standalone rerun after a timeout during password recovery. `python tests/account/refresh_401.py` passed all five session checks. Both used a local service with synthetic accounts.
- `python -m unittest research.test_boards` passed two tests. A separate on-demand search for a sample analyst profile reached ten public boards and returned six matches at test time.
- `git diff --check` passed.

No database, collector schedule or deployment changes. Check a hosted account against real collected records before rollout. The separate Lever repair in PR #39 was outside this branch.
