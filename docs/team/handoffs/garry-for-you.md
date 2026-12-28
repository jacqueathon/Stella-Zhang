# For you dashboard and archived skill comparisons

Garry Chilton (@garrychilton) · `codex/garry-for-you` · based on `origin/main` at `7881d94`
Garry Version 9 - Redesign For you and compare skills across archived roles

## Changes

- Keep My matches and Browse jobs visible up front. My matches shows the search criteria on hover and focus. Group the current task or goal with saved jobs, applications and interviews. The decorative mountain shrinks alongside View progress.
- Use the existing To-do ordering and completion handler. Keep the replacement hook used by #180. Without an open task, show the profile reminder, most recently saved eligible job or current career goal.
- Navigation, For you and Progress count live postings and research roles consistently.
- Show three archived matches on For you. Every archived card and job brief has an expandable comparison. The small preview and the full terrain use that posting's ordered skill tags and the current profile. Only matching tags produce peaks. The terrain loads on first expansion and selections are local to each figure.
- Use explicit skill tags for comparison. Experience, eligibility, qualifications and other requirements stay in the brief. Roles without tags show a message instead of a score.

## Verification and review

- `git diff --cached --check` and `node --test tests/*.test.mjs` passed. The dashboard tree passed 376/376 and a temporary combination with the motion fix and #179, #180 and #181 passed 387/387.
- `node tests/account/synthetic-browser.mjs --planner-only` passed on the combined tree at 1440 and 390 pixels. Additional local Chrome checks covered keyboard activation, independent chart selections, all 10 archive entries and their briefs at both widths, navigation, task updates, transfer dialogs and the demo. Tests used mock account data.
- Prefer the shared motion fix in `codex/garry-motion-layout` alongside this change for consistent workspace styling under reduced motion. Neither the planner nor the transfer PRs are required to use the dashboard.
- Temporary integration checks across open PRs found no new conflicts. #172 already has Jobs conflicts with main and #174 targets #172.
