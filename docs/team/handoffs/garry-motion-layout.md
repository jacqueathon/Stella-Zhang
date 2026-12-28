# Workspace layout under reduced motion

Garry Chilton (@garrychilton) · `codex/garry-motion-layout`
Garry Version 8 - Keep workspace styling independent of motion preferences

## Scope

- Close the motion preference query immediately after the entrance animations. Theme rules, hero overflow and responsive navigation now apply under either setting. The existing reduced-motion overrides still run.
- This is a follow-up to #179 at `e1b5bcb`. That PR closes the query at the export dialog. This change moves the same brace earlier. Reviewing against `codex/garry-export-picker` keeps export code out of this diff.
- The base of #179 is `dc652da`. Main at `7881d94` has identical content for the affected stylesheet. A temporary combined tree includes the newer job brief and evidence updates.

## Verification and review

- `git diff --cached --check` passed. The regression test checks balanced braces and the scope of the theme and layout rules.
- `node --test tests/*.test.mjs` passed 367/367 on main with #179 and this fix, and 387/387 with For you, #180 and #181 added.
- Local Chrome checks with mock data covered both motion settings, viewport widths from 320 to 1440 pixels, navigation, planner, export and restore.
- Review this change with #179. If #179 lands first, check that this PR targets main and shows only these three files. Keep exactly one closing brace after the entrance animations. No deployment or production data changes are needed.
