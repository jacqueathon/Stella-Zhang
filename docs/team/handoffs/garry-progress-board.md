# My progress and View saved job

Garry Chilton (@garrychilton) · `garry/progress-board` · Garry Version 11 - Redesign My progress and open the exact saved job. The pull request records the commit hash.

## Integration

This PR targets `codex/garry-restore-formats` at `7b887e7` (#181). Both changes touch the original Progress header. Review #181 first. Once it lands, confirm that the base is main and the diff still contains only the eight Progress files before merging.

Tested with main `7881d94` in a temporary repository. The merged application and tests match the approved preview. The two merge orders produced identical files with #168, #173, #178, #179, #180, #181, #184, #185 and To-do `c3d3ac0`. Comparing each branch with and without Progress using `git merge-tree --write-tree` showed no new conflicts. Jobs drafts #172 and #174 already conflict with main in the same files and were excluded from the combined test run.

## Behavior

- Open a saved posting in Jobs. Its card opens first in the correct stage with the job title focused. Returning to Jobs restores the result and submitted filters. The posting key and search are kept in memory, outside the URL and browser history.
- The desktop board and list use the same content. Phones have one list with no empty stages. The filters cover saved item type, application status and board stage. Suggested moves require an explicit click.
- Each stage groups its entries in one panel. The role and employer appear before the note. A single Filters button reveals the selectors and the overall totals when unfiltered. The selected entry has a blue edge. Empty conversation plans keep only the heading and Add a plan.
- Initials and stage dots use the stage color. Application badges reflect the job status independently. The full employer or contact name and the status stay visible. Screen readers skip decorative initials.
- The three-dot menu keeps employer links, notes, referral status, removal and task creation on the item. The existing planner, export and restore buttons keep their original actions. Sync controls have one home in the footer.
- A button with `data-action="open-saved"` and the saved item key in `data-id` can reopen a record from To-do. Counts use only an explicit `sourceLeadId` on each task. The separate To-do change owns creating and persisting those links. Practice roles keep their own field.

## Checks

- `node --test tests/*.test.mjs` passed 375 tests on the PR, 377 with main and 405 with all compatible changes. Tests ran in clean copies because the Atlas release fixture skips source directories with dots in their Windows paths.
- `node tests/account/progress-board-browser.mjs` passed on the PR and combined build in Chrome at 1440, 1024, 390 and 320 pixels. Covered duplicate job titles, focus, Back, Forward, filtering, saving, editing notes, status and stage changes, reload and removal. All six default-motion screenshots matched the approved preview byte for byte. #184 fixes the existing shared navigation difference under reduced motion.
- Synthetic checks at 1440 and 390 pixels covered sync, pause, editing and resume on this branch. The combined build also opened the planner, Export and Restore, linked a task, reopened the right job, completed the task and retained the note.
- `git diff --check` passed. Physical devices and live accounts were not tested.
- `node tests/account/synthetic-browser.mjs` stops at line 68 when its mock reads `page_number` from null. Reproduced on unchanged main and #181 before reaching Progress. The separate Progress browser test passes.
