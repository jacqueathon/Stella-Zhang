# Task handoff: Career style questionnaire for new students

- Contributor / GitHub username: Mike Khant / mikekhant
- Task branch: mike/career-style-questionnaire
- Latest main commit integrated: 24975d5
- Checkpoint label: Mike Version 5 - Add career style questionnaire and job-type matching
- Checkpoint commit: see pull request/session message
- Pull request: not opened yet
- Status: local only

## Goal
When a new user arrives, collect their personal details (name, email, phone, target industries and so on), ask interesting multiple-choice questions about their personality, and match them with the kinds of jobs their style fits. Myers-Briggs and CliftonStrengths ideas may be used.

## Completed
- Invitation shown once to new students (demo: after the profile is first saved; signed-in: first dashboard visit), plus a home page card.
- **About you** step, sixteen original questions (one per screen, progress saved after every answer), and a results screen with four preferences, a strengths mix and the five closest of sixteen kinds of work, each with reasons, a caution where the work leans the other way, titles to search for and matching roles from the job list.
- Add a next step to To-do, retake, edit About you.
- Signed-in customers: answers also sync to a new `career_style_responses` table through a store passed to `mountCustomer`. Works without the table.
- Export and Restore backup carry the answers.

Files: `dist/career-style.mjs` (questions, scoring, matching, validation), `dist/career-style-view.mjs`, `dist/career-style.css`, hooks in `dist/app.mjs`, a store in `dist/account/account.mjs`, one line in `dist/workspace-backup.mjs`, `supabase/migrations/20261220040000_career_style_responses.sql`, `tests/career-style.test.mjs`, `tests/career-style.sql`, `docs/career-style.md`. `tests/profile-switch.test.mjs` is updated because saving a new profile now opens the invitation.

## Decisions
- **Original questions, clearly labelled.** MBTI and CliftonStrengths are proprietary instruments, so their items and result names are not reproduced. The screen says it is neither assessment. Four-letter shorthand is shown only as an informal reading, and not at all when any preference is balanced.
- **Rule-based matching**, no AI service. See `docs/career-style.md` for the formula. Stated focus and skills can add at most 9 points.
- **Honest framing.** Scores describe fit of working style, not ability; the results say a lower score "means a different day-to-day, not that you could not do it".
- **Phone is optional** and the form says why it is asked and that HydraStack does not call or text.
- **Separate table, not new columns** on `customer_workspaces`, so the existing account load path and its column fallbacks are untouched. `owner_id` is not writable by customers; the upsert relies on the `auth.uid()` default.

## Validation
- `node --check` on the five changed or new modules: pass.
- `node --test tests/career-style.test.mjs`: 10 tests, 10 pass.
- `node --test tests/*.test.mjs`: 158 tests, 152 pass, 6 fail. The same 6 fail on `main` (24975d5) and are fixed by `mike/fix-stale-tests`.
- Headless Chrome (Playwright), demo: 15 checks pass, 0 JavaScript errors (invitation, validation, chips, resume after reload, Back, results, linked roles, home card, To-do, retake, Not now remembered, phone width).
- Headless Chrome, signed-in dashboard mounted with stand-in account services (no Supabase): 6 checks pass. New customer is invited, email is read-only, About you and final answers reach the store without `owner_id`; a returning customer's answers are restored without a prompt; with the table missing the flow completes and reports that sync is unavailable.
- Migration and `tests/career-style.sql` run on a local PostgreSQL 16 with a minimal stand-in for Supabase's `auth` schema and roles: both pass.
- Not tested: a real Supabase project (no access from this workspace). The PostgREST upsert behaviour is assumed from the SQL it generates; please run step 2 of the rollout in staging.

## Remaining work
- Team review of the sixteen work profiles and the question wording.
- Apply the migration in staging, then production, if account sync is wanted.
- Target industries and roles collected here are not yet copied into the account profile's own `industries` / `target_roles` fields.
- README is not updated in this branch to avoid colliding with other open work.

## Conflicts or questions
- Is storing a phone number wanted at all before there is a feature that uses it? It is optional and easy to drop from the form.
- Touches `home()`, the profile save handler, `clearResearch`, `mountCustomer` and adds new handlers in `dist/app.mjs`.

## Local work
None.
