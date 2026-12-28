# Plan my next steps

Garry Chilton (@garrychilton) · `garry/next-steps-drawer` · based on `dc652da`

**Garry Version 6 - Redesign Plan my next steps with all 29 practice roles**

The pull request records the exact commit hash. Teammate review is pending.

## Behavior

Open the planner from For you, To-do or My progress in a signed-in workspace. The drawer shows up to three open tasks with a count, a way to show the rest and an undo action after completion. It keeps the current page open while reviewing, adding or editing a task. Escape leaves the editor or search before closing the drawer.

The first suggestions use the student's reminder, saved leads and relevant practice projects. Find a role searches the 29 practice briefs by role, title and description. Selecting a role puts it first within its group. Numbering starts at 1 for each group. An unavailable ranking download leaves the task list, manual entry and practice directory usable.

Tasks created from a practice brief carry an optional `practiceRole` drawn from the catalog. It lets the drawer show the same brief after a rename, reload or JSON restore. Earlier tasks still work. The catalog excludes already saved exercises, including completed tasks and the original long project titles. No migration or new dependency is required.

## Verification

- `node --test tests/*.test.mjs` passed all 368 tests.
- `node tests/account/planner-browser.mjs` passed at 1440×900, 390×844 and 320×640 in Chrome. Covered all 29 roles, numbering, keyboard focus, inline changes, undo, reload, a blocked ranking download, JSON export and Jobs controls.
- `node tests/account/synthetic-browser.mjs --planner-only` passed at desktop and phone widths with synthetic account setup. The full account script stops in the separate networking flow where it expects Prepare talking points in the contacts list.
- Browser runs used the existing Playwright module and Chrome channel environment variables. They used synthetic data and no production account.

## Compatibility

The base includes #166 and #165. The planner styles are scoped to its dialog. An isolated copy with the export picker from #179 (`e1b5bcb`) passed the 368 tests and the planner browser checks. No other task branch is required.

Check the drawer on a touch device with the on-screen keyboard open before merging.
