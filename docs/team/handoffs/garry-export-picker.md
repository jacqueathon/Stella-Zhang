# Export progress picker

Garry Chilton (@garrychilton) · `codex/garry-export-picker` · base `dc652da`

## Scope

Progress and To-do share the same three full-width buttons. PDF opens the print dialog. Excel and JSON download files. The format keys, workspace lock, file contents and restore flow are unchanged.

The original CSS put the picker inside an unclosed `prefers-reduced-motion: no-preference` block. Closing that block immediately before the picker preserves the behavior of preceding dashboard rules. Only the hover transition depends on the motion preference within the picker.

## Verification

- `node --check dist/progress-export.mjs` and `git diff --check` passed.
- `node --test tests/*.test.mjs` passed all 364 tests in a clean export of the local changes. An unrelated Atlas test filters out the source directory when its Windows path contains a dot, so it failed in the original worktree under `.codex`.
- Checked the demo and a synthetic account in Chrome. Tested 320–1440px widths, a short landscape viewport, enlarged text, both motion settings, keyboard focus and dismissal. Downloaded Excel and JSON, checked the report frame and intercepted the print call. The native Save as PDF step still needs a manual check.
- Compared all five open PRs against the base and the preview. No new conflicts. A temporary copy with #168, #173 and #178 passed all 370 tests. #172 already conflicts with main in Jobs, and #174 targets #172.

## Review

Open Export progress from either Progress or To-do with reduced motion enabled. Each row should remain clickable across its full width. Check Save as PDF in the native print dialog. Keep the checkpoint and final commit hash in the PR when published.
