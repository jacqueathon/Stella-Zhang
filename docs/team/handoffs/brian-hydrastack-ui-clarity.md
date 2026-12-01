# HydraStack UI clarity refinement

- Contributor: Brian Uong.
- Task branch: `brian/hydrastack-ui-clarity`.
- Base: `8cccc0929dc7a7e01278afa74152a02a8b8d5585`, main after PR #27.
- Checkpoint label: not assigned; local review work only. Exact local commit is reported in the session response.
- Publication: not pushed, merged, or deployed.

## Changes

Preserve Ghost White, Cool Gray and Freezing Blue while correcting foreground/background pairs. The profile summary previously inherited near-white text while `.main .panel` forced its background to near-white; its dark surface now has sufficient specificity. Secondary labels, event dates and the ATLAS badge are darker. Selected filters have explicit opaque foreground/background pairs. Inputs and secondary buttons have clearer borders, and card corners and surfaces are more consistent.

Replace abstract navigation figures with stable overview, briefcase, people, checklist, board and profile icons. Counts remain derived from the active workspace, while icons no longer misleadingly imply measurements. Rename the visible overview tab to For you and remove the strip explaining abstract figures. Keep the sliding selection marker, with a solid Freezing Blue active tab and dark text. Mobile keeps all six labelled destinations, omits the tiny count line, and has at least 46 by 62 pixel targets at the narrowest tested width.

Reduce oversized headings so content starts higher, retain the interactive skill terrain, and distinguish the overview feature from the white task panel. Existing profile, matching, saving and task handlers are unchanged.

## Verification

- `node --test tests/*.test.mjs`: 66 passed, 0 failed.
- `node --check dist/app.mjs` and `node --check dist/atlas-instruments.mjs`: passed.
- `git diff --check`: passed.
- Local HTTP preview in Chrome: all six destinations checked on desktop and at 390 by 844. Overview also inspected at 320 by 740; no horizontal document overflow or clipped navigation labels.
- Sample Maya workspace: save a job and a contact, add and complete a task, verify navigation counts and progress board, then reload and reselect Maya to confirm persistence.
- DOM computed-color check of rendered text across all six main screens found no below-threshold pairs after fixes (4.5:1 normal text, 3:1 large text). This is a focused check, not a complete accessibility audit; it does not evaluate every modal, gradient or browser extension.
- Profile card visually inspected before and after; overview, progress, task and phone layouts inspected.
- Keyboard Tab from profile navigation reached Switch profile with a solid 3 px focus outline.
- Reduced-motion emulation: terrain and navigation elements reported no CSS animations. Emulation and viewport overrides restored afterward.
- No application console errors observed; an unrelated Grammarly extension error was present.

## Remaining scope

Hosted account/Supabase flows and native Safari were not exercised. Demo verification data lives only at the local preview origin. The earlier checkout and main branch were preserved. No merge conflicts or unresolved product decisions.
