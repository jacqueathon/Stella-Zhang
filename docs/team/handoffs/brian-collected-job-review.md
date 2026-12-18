# Explore jobs and interview preparation

Brian Uong (@Brian-Uong) · `brian/collected-job-review` · base `b30af59` · Brian Version 12 - Connect collected jobs to interview prep and preserve searches.

## What changed

- Open Job details in Explore jobs and choose Prepare for this role to compare the collected description with the current profile. The comparison uses the existing local model, the original allowlisted link and the listing's last observation. It makes no additional board or detail requests.
- Submitted filters and the page number stay in memory while switching dashboard tabs. Clear resets both. A reload, sign-out or account change discards them.
- A refresh reopens the same listings if they are still on the current page, fetching current descriptions. Failed refreshes keep existing results. Superseded requests are cancelled. Partial analysis data no longer hides a readable description.
- Four Jobs tabs use two columns on narrow screens. Live matches remains on demand and Explore jobs keeps its four-hour visible-tab refresh.

## Verification

- `node --test tests/*.test.mjs` passed 116 tests.
- `node --test collectors/hydrastack/checkpoint.test.cjs collectors/hydrastack/intelligence.test.cjs` passed four tests after installing the collector and v52 dependencies from their lockfiles.
- `node tests/account/synthetic-browser.mjs` passed in Chrome at 1440×900 and 390×844. The local service simulated two result pages, detail retrieval, refresh failure, recovery, a role comparison and clearing filters.
- `git diff --check` passed.

No database, collector schedule or deployment changes. Check a hosted account against real collected records before rollout. The separate Lever repair in PR #39 was outside this branch.
