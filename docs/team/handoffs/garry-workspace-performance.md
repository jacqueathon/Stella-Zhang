# Dashboard, Progress and To-do performance

Garry Chilton (@garrychilton) · `garry/workspace-performance` · main `f248eea`. See the PR for the exact checkpoint, measurements and compatibility results.

## Implementation

- Run `npm ci`, then `npm test` on clean sources. Run `npm run build:account` with the existing public settings on a disposable deployment copy. The build rewrites the account and demo entry script URLs in that copy. Publish the complete resulting `dist/`, including shared chunks.
- esbuild 0.25.12 is a pinned MIT build dependency. It combines existing modules, keeps the account config external and leaves PDF reading on demand. No hosted service or extra database call is needed.
- A signed-in dashboard can fetch public code during the profile read. The existing ownership, session and generation checks still gate rendering. Account settings and profile editing skip the dashboard hint.
- Progress reuses matching cards only when the ordered results shrink. Keep the normal renderer for different data, filters, newly visible cards or incomplete columns. Keep this fallback when integrating incremental loading.
- To-do reuses the existing task selector, counts, saved labels, rows and save path. Rebuild on changed ownership, storage, date, source labels or changed rows. Search and completion keep the draft and accessible counts. The two date formats are reused.
- No design or CSS changes. The full render remains necessary for data changes and wider searches.

## Checks and follow-up

- Compare clean builds against main with synthetic account data. Check both themes, a first visit, Progress search, a completed task and a draft. Run the planner and Progress scripts in `tests/account/` against source before building.
- Review the recorded phone results as local Chrome simulations. Check a physical phone and a real account separately before production rollout.
- No dependency on another open PR. Older drafts #172 and #174 need their existing main conflicts resolved independently. Recheck the account preload and job path if those drafts change.
