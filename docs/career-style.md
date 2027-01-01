# Career style questionnaire

Students can choose a three-minute questionnaire from Career Styles on Home. No résumé or contact details are required.

## What the student sees

1. **Invitation.** Students can start or choose **Not now**. The home card remains available.
2. **Questions.** Each of the sixteen questions appears on its own screen. Progress is saved after every answer, so students can come back later.
3. **Results.** One of eight working styles summarises the strongest of four domains and the direction of the energy preference. The result shows three suggested kinds of work, with more detail below on preferences, strengths and job families. Students can add a next step to their To-do list or retake the questions. Students with previously saved **About you** details can still edit them.

The working style is calculated for display. It does not change job or contact rankings.

## How matching works

All rules are in `dist/career-style.mjs`; there is no AI service.

- Eight questions place the student on four either/or preferences (two questions each). Eight more each ask them to choose between four strengths.
- Each kind of work has a hand-written profile on the same eight measures. The score is 100 minus half the average preference gap and half the strengths gap. A stated career focus or job title adds 5 points and each matching skill adds 2 (up to 4), so style decides most of the order.
- A preference within 0.2 of the midpoint is reported as **Balanced**.

The questions are original. They borrow the idea of four either/or preferences from Myers-Briggs type and the idea of four families of strengths from CliftonStrengths. The feature is neither assessment and is not affiliated with their publishers; the results screen says so. The work profiles are a starting hypothesis written for this app, not research findings, and should be reviewed by the team. Results must not be used to screen or rank people.

## Where answers are stored

- Demo profiles keep answers in the browser workspace and include them in progress backups.
- Signed-in customers use existing private career sync, which can be paused on this device. The older questionnaire store remains available in the app's fallback path.
- The working style label and job suggestions are recomputed from saved answers. They need no new storage or migration. Older **About you** records may contain contact information. Treat exports as personal data.

See [the integration handoff](team/handoffs/mike-upload-resume.md) for the optional résumé review and test coverage.

## Legacy fallback

The original questionnaire migration is `supabase/migrations/20261220040000_career_style_responses.sql`. The fallback uses `public.career_style_responses` when the private vault is unavailable and a style store is configured. If that table is unavailable, the fallback keeps answers on the device.

The original `tests/career-style.sql` checks the fallback upsert and owner isolation in an isolated database with two auth users. It rolls back its writes.
