# For You and Up Next continuity

Garry (@garrychilton) · `garry/phase2-continuity` · based on main `abf92b5` including #238 `fe4169e`. `Garry Version 30 - Keep Up Next linked to the right task and saved job`. See the pull request for the exact commit. Ready for teammate review after desktop and mobile approval.

## Scope

- Signed-in Standard only. The planner passes the exact saved job key through review and save, even after renaming a task. No text matching or retroactive linking. Recheck the current lead during the write. Ignore completed, rejected, withdrawn and declined jobs for automatic suggestions. Preserve existing tasks, reminders, practice roles, ordering and user control.
- Opening To-do from Up Next selects Open and focuses the original task, with a fallback to the filter when unavailable. Normal navigation retains the current filter. Completing the task keeps focus on the next checkbox or existing fallback action.
- Reuse the local workspace events and focus listener. Defer cross-tab refresh while a modal or edit is pending. Refresh only the widget on ordinary task changes, keeping the saved-job fallback and counters current when leads change.
- No CSS, template, content, theme, schema, package, hosted service or additional API calls. Use existing sourceLeadId, saveTask, taskWidget, navigate and workspace reads. Reuse the existing open-job rule. Remove the unconditional full-page redraw for Standard Up Next completions. Hissy retains its original planner and navigation behaviour.
- In Chrome with the same fictional account the existing linked-task case matched pixel for pixel in both themes. Saving a planner task now exposes the existing saved-job button in Standard (240 to 241 For You descendants). At 390px the existing To-do link wraps. Hissy planner captures matched too. No horizontal overflow at either test width.
- The four changed modules totalled 59,167 bytes before and 60,084 after when individually gzipped with Node (+917). In the settled fixture, completing two consecutive tasks detached 418 then 419 descendants of `#main` before and 12 each time after. The browser recorded three favicon resource entries per completion before and zero after. These are offline rendering measurements, not network or timing estimates.
- On focus or an existing workspace notification, Standard can reread local state. Compare tasks and leads before updating so unchanged data leaves the widget alone. Keep the full render when saved items change because the rest of the dashboard depends on them.

## Verification and next checks

- Clean exports with cached packages, test-only local settings and offline Chrome. Baseline `npm test` passed 672. `npm test` passed 673 and `npm run build:account` passed for this change alone and combined with #249 `742f6d18`, #221 `47fad127` and #173 `1ac38eb0`. Both merge orders agree. #249 edits separate Progress logic and keeps the dashboard fixture compatible.
- `node tests/account/up-next-browser.mjs` passed alone and combined in both themes at 1366 and 390px. Exercised planner save, exact job reopening, completed-filter recovery, focus, two local tabs and a draft left open. The existing connected-role and progress-board browser tests passed alone and combined. Existing planner and hissy-release browser tests also passed in isolation.
- #244 `887fe74a`, #222 `26f8ba3e`, #172 `4ae5a6b3` and #174 `c780dc8b` have the same conflicting hunks against main with and without this change. Scoped feature and task tests on those heads passed (34, 37, 18 and 14 respectively). #174 targets #172. Retest the combined app after those branches reconcile with main.
- No dependency on other open PRs. For review, leave To-do on Completed, save a renamed job suggestion in the planner, then open To-do from Up Next. Expect the correct open task and a link back to the original posting. Ordinary To-do navigation keeps the chosen filter.
- Two tabs used synthetic local data. Sign-out, real account isolation and sync on two physical devices still need a separate live check.

## Size against main

Application +75 / −15 / net +60. Tests +125 / −0 / net +125. Documentation +25 / −0 / net +25. No other changes or binaries.
