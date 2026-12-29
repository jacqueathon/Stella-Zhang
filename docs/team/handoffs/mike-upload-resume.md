# Task handoff: Upload Resume at sign-up

- Contributor / GitHub username: Mike Khant / mikekhant
- Task branch: mike/upload-resume
- Latest main commit integrated: b1b1c4e
- Checkpoint label: Mike Version 11 - Add required resume upload with career details and personality types
- Checkpoint commit: see pull request/session message
- Status: local only when written

## Goal
Read a new student's resume at sign-up and tag their account with career details and their personality result, for the team's reference.

## Completed
- **Upload Resume** on the profile form: PDF or Word, required for new accounts, optional for existing ones.
- Years of experience, industry with most experience, other industries and their relevance, location, recent titles, phone and LinkedIn link saved to a new private table. See `docs/resume-details.md`.
- The questionnaire no longer asks for personal details. Results name one of eight personality types and the types of jobs that fit. The result is saved to the same row.
- Personality gives the job archive and people list a small nudge.
- Privacy wording on the account page and homepage FAQ matches what is saved.

## Decisions
- Fixed rules in the browser. No AI service.
- Only the details are saved, not the file or its text.
- Details are saved before the profile, so a new account never exists without them.
- Skills, years of experience in job matching, and a list of companies to contact were left out at Mike's request.
- Live matches is unchanged: PR #220 is editing that file.

## Validation
- `node --test tests/*.test.mjs`: 462 tests, 462 pass.
- Local PostgreSQL with the project's stand-in auth schema: migration applies and `tests/customer-insights.sql` passes.
- Headless Chrome with the synthetic account service: 15 checks pass, 0 JavaScript errors, using generated PDF and Word resumes.
- `tests/account/browser.py`: the sign-up steps pass, including the new resume step. The script then stops where it expects the career goal on the home page, which changed in PR #185. It also failed on `main` before this branch.
- Not tested: a real Supabase project, and resumes from many different templates.

## Remaining work
- Apply the migration.
- The terms and conditions page is separate work. It should cover the details listed in `docs/resume-details.md`.
- Students with only a scanned resume cannot sign up.

## Local work
None.
