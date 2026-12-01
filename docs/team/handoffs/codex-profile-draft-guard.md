# Profile draft protection and restore test repair

## Revision

- Contributor is Codex, working on Brian's requested fixes.
- Task branch is `brian/profile-draft-guard`.
- Base is `daf1352986ffcfa313e3eeb0beea789be6769491`.
- Checkpoint is `Codex Version 1 - Protect profile drafts and repair restore test`.
- The pull request records the resulting commit SHA and publication status.

## Changes

`dist/app.mjs` captures the rendered My profile form values. All Switch profile controls open a confirmation when those values differ. Keep editing, the dialog close button and Escape preserve the existing form and return focus to the invoking control. Discard opens the chooser and focuses its heading. Pristine, reverted and saved forms switch immediately. Résumé reads remain bound to their original form and profile, including after a delayed read.

`tests/workspace-backup.test.mjs` gives the dialog fixture the attribute methods used by the application. Its existing preview, cancel, storage rejection and retry assertions now run successfully.

`tests/profile-switch.test.mjs` exercises application event handlers with synthetic forms and an IndexedDB stand-in. It checks all eleven fields independently, dismissal and focus, explicit discard without writes, pristine/reverted switching, saving, reselecting two profiles and delayed résumé import isolation.

## Validation

- `node --check dist/app.mjs` passed.
- `node --test tests/*.test.mjs` passed all 66 tests, zero failures or skips, Node 24.22.3.
- `git diff --check` passed.
- Cloud Chromium preview exercised Alex and Maya with synthetic edits. Editing all eleven fields then pressing Enter on Switch profile focused Keep editing. Enter on Keep editing and Escape preserved every value and returned focus to Switch profile.
- Explicit discard returned focus to the chooser heading. Reselecting Alex restored the previously saved values. Maya retained its own values.
- Saving a synthetic name and résumé, reloading, choosing Alex and opening My profile recovered both values. Switching from that saved form took one action.

## Replay

Serve `dist/` over HTTP. Choose Alex, open My profile, modify every field and activate Switch profile. Check Keep editing, Escape and header Close separately. Verify the draft and originating focus after each. Discard, choose Maya, then return to Alex and verify the saved values. Save another edit, reload and reselect the profile. Repeat from a pristine form and after reverting an edit.

## Limits

Browser validation used the available desktop viewport. A dedicated mobile viewport and physical mobile keyboard were not rerun in this revision. Node form and storage fixtures simulate browser APIs. Hosted Supabase, email callbacks and real database access remain outside this fix's verification. The draft guard covers Switch profile actions. Other navigation and tab closure retain their existing behavior.
