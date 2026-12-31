# Workspace style consolidation

Garry Chilton (@garrychilton) · `garry/consolidate-styles` · Garry Version 16 - Restore standard previews for workspace style consolidation
Base `f248eea61e6bfb2d2d457ec0807fd86cd82fe8e4`. [PR #232](https://github.com/jacqueathon/Stella-Zhang/pull/232) records the exact checkpoint and review status.

## Changes

- Remove 328 unused CSS rules, the unused network-map lookup and the local taskCounts import. Preserve dynamically built classes, both themes and reduced motion.
- Share Export and Restore layout in the existing imported sheet. Keep their file formats, actions, review state and focus behavior. Six lazy loaders now use addStylesheet in core. To-do installs listeners only on insertion. The separate imports in Career Style and Progress keep concurrent import edits independent.
- Use the standard build filter from #169. Application changes remain eligible for Vercel previews.
- The 16 frontend files shrink by 25,533 bytes of LF source and 5,566 bytes when individually gzip-compressed at level 9. No new requests or dependencies. Application +90 / −319 (net −229), tests +28 / −0 (net +28), documentation +19 / −0 (net +19). No other files or binaries changed.

## Validation and integration

- `node --test tests/*.test.mjs` passed on main (543) and with the cleanup (544). With #173, #221, #222, #228 and #229 together, 570 and 571 passed respectively. `node scripts/build-pdf.mjs` and `node scripts/build-account.mjs` passed on both pairs with mock settings.
- `node tests/account/planner-browser.mjs` and `node tests/account/progress-board-browser.mjs` cover #180, #186 and #187. Local Chrome comparisons cover Standard and Hissy, keyboard focus, Export and Restore (#181), narrow layouts and the saved-job flow. No live account or production data was used.
- `python -m unittest test_archive` in ops/capacity passed. The build filter was checked with this branch, main, another branch and no ref.
- #222 applies cleanly in either order. #172 and #174 already conflict with main. The conflicting sections are unchanged. Their own suites passed before and after removing the seven shared obsolete job-feed rules (361 and 363 tests respectively). See [V12 Jobs](v12-demand.md) before revisiting those drafts.
- No required merge order with compatible branches. The PR lists the latest reviewed heads and test scope. Recheck on branch movement.

## Garry Version 25 · 31 December 2026 UTC

Combined equivalent Export and Restore selector pairs without changing specificity. Removed unused hero and Progress action styles from the older For You and Progress layouts. This saves 27 application lines.

Against main 6336600, 544 Node tests and the build passed. The eight Garry branches passed 584 tests together. All 84 Chrome screenshot pairs matched across six widths in both themes. This branch combines cleanly with #236. Its conflicts with #222, #228, #233 and #234 remain separate. Drafts #172 and #174 still need their existing conflicts resolved. Application +89 / −345 (−256), tests +28 / −0 (+28), documentation +25 / −0 (+25), other +0 / −0 (0). No binary changes.
