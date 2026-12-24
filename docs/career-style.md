# Career style questionnaire

A three-minute questionnaire for new students: contact details and target industries, then sixteen multiple-choice questions about how they like to work, then the kinds of jobs that reward that style.

## What the student sees

1. **Invitation.** Shown once: in the demo after a profile is first saved, and on a signed-in customer's first dashboard visit. **Not now** is remembered. A card on the home page offers it again at any time.
2. **About you.** Name, email, phone (optional), what they are looking for, target industries, job titles in mind and a LinkedIn profile link (optional). A signed-in customer's email comes from their account and cannot be edited here.
3. **Questions.** One per screen. Progress is saved after every answer, so closing the dialog or reloading resumes where they stopped.
4. **Results.** Four working preferences, a four-way strengths mix, and the five closest of sixteen kinds of work with a score, the reasons, anything that leans the opposite way, job titles to search for, and matching roles already in the job list. They can add a next step to the To-do list, retake the questions or edit About you.

## How matching works

All rules are in `dist/career-style.mjs`; there is no AI service.

- Eight questions place the student on four either/or preferences (two questions each). Eight more each ask them to choose between four strengths.
- Each kind of work has a hand-written profile on the same eight measures. The score is 100 minus half the average preference gap and half the strengths gap. A stated career focus or job title adds 5 points and each matching skill adds 2 (up to 4), so style decides most of the order.
- A preference within 0.2 of the midpoint is reported as **Balanced**.

The questions are original. They borrow the idea of four either/or preferences from Myers-Briggs type and the idea of four families of strengths from CliftonStrengths. The feature is neither assessment and is not affiliated with their publishers; the results screen says so. The work profiles are a starting hypothesis written for this app, not research findings, and should be reviewed by the team. Results must not be used to screen or rank people.

## Where answers are stored

- **Demo profiles:** in the browser workspace (`state.style`), with tasks and leads. Included in **Export progress** and **Restore backup**.
- **Signed-in customers:** in the browser workspace, and also in `public.career_style_responses` once the migration below is applied. On a new device the saved answers are restored and the invitation is not shown again.

Phone numbers and email addresses are personal data. They are stored only in the customer's own row; row-level security limits every read and write to the owner, and the customer can delete their row.

## Rollout for signed-in customers

1. Review and apply `supabase/migrations/20261220040000_career_style_responses.sql` in a staging project first.
2. Run `tests/career-style.sql` in an isolated database that has two `auth.users` rows. It checks grants, the upsert the dashboard uses, and that one customer cannot read or change another's row. All writes are rolled back.
3. No environment variables or Edge Functions are needed.

Until the migration is applied nothing breaks: the read fails, answers stay on the device and the student sees "Saved on this device. Syncing to your account is unavailable right now." after finishing.

## Removal

Delete the `styleCard` line in `home()` and the `offerStyle` / `adoptRemoteStyle` calls in `dist/app.mjs` to hide the feature. To remove stored answers: `drop table public.career_style_responses;`.
