# To-do and linked follow-ups

Garry Chilton (@garrychilton) · `garry/todo-follow-ups` · based on `origin/main` at `7881d94`. The pull request records the checkpoint and commit. Leave review and merging to a teammate.

## Behavior

- Review tasks by due date, filter by status and search by task, saved item or employer. Details reveals the date, priority and saved item fields. Edit a task to change or remove a link.
- **Add to To-do** in Progress turns the next-step note into an editable title. Completing, reopening or deleting the task leaves the note and stage unchanged.
- `sourceLeadId` stores the exact saved key. Lookups stay in the active workspace. Existing tasks remain independent until linked. If the saved record disappears, the task remains usable. Account sync and JSON backups preserve links. PDF and Excel reports omit the keys, so they cannot reconstruct links.

## Integration

- `dist/todo-list.mjs` and `dist/todo-list.css` own the list. The task forms and home preview remain in `dist/tasks-view.mjs`. The page uses the shared Export action, so #179 supplies its picker to both To-do and Progress. The planner in #180 keeps `practiceRole` independent of `sourceLeadId`.
- The current Progress board focuses the matching card. The new board on `garry/progress-board` handles `open-saved` first and reads the same IDs for counts. Retire the original card fallback once the board lands.
- Compared `git merge-tree --write-tree --name-only` results for main and To-do against each open branch. #168, #173, #178, #179, #180, #181, #184 and #185 combined cleanly. Adding To-do first or last produced identical trees, including a second check with the Progress redesign. #172 and #174 had identical pre-existing Jobs conflicts against main and were excluded from combined tests.

## Validation

- `node --test tests/todo-follow-ups.test.mjs tests/tasks.test.mjs tests/lead-tasks.test.mjs tests/workspace-backup.test.mjs tests/progress-sync.test.mjs` passed 41 tests.
- `node --check` passed on each changed module. `npm run build:account` used local fixture settings with the locked Supabase bundle and, where required, PDF.js assets. Clean temporary copies avoid a hidden directory in the Atlas release test.
- `npm test` passed 373 tests on To-do and 373 with #179, 400 with all eight compatible PRs and 405 with the Progress board included. A separate check paired a practice role and a saved item through edits, completion and unlinking and confirmed all three shared export formats.
- In a fictional workspace, saved a role and created a follow-up. Completed the task and reopened the same saved item from Completed on mobile. The new board showed one completed follow-up and left the stage at Saved. The original board focused the correct card. Tested the expanded fields at 320px.
- No production account, live sync service or deployment was used. Review signed-in sync on a test account before release.
