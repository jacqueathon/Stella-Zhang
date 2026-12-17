# Student profile, job search and local career tools

Brian Uong (`Brian-Uong`) · `brian/student-job-preferences` · based on `main` at `fdf917a` after PR #34.

Checkpoint `Brian Version 11 - Expand student profiles and add on-demand career tools`. The pull request records the published hash.

## Behavior

Jobs opens Live matches, with separate Archive and Companies tabs. For you links to the live search. Find matching jobs and Refresh matches are the only triggers for employer requests. Results remain available while navigating dashboard tabs. Editing the profile reloads the account and clears the previous search.

The signed-in editor and settings use the account route for the top return link. Students entering the editor through Jobs return there on save or Back to jobs. The public homepage link used to take signed-in users away from the app even though it did not call sign-out. The explicit Sign out button still ends the session.

The profile offers 25 career focuses and a custom option. It accepts multiple cities or regions separated by commas. The model uses target titles, degree, experience, industries, location, opportunity type and work arrangement as ranking signals. Availability and graduation dates prompt checks with the employer. Search coverage is still ten boards. No sensitive identity or eligibility documents are required.

## Site review and local matching

The signed-in experience uses the existing TF-IDF and truncated SVD weights through `dist/career-coach.mjs`. The scorer combines cosine similarity and normalized term overlap. The browser fetches the public weights once on first use. No account data is included in that request. The tools are retrieval, ranking and template-based assistance. There is no generative API, API key, scheduled agent or external résumé upload.

| Area | Scope and review points |
| --- | --- |
| Profile | Recognize explicit skill terms in experience or a temporary excerpt, rank them by goal, and let the student add each to the draft. Only Save workspace writes the selected skills. |
| For you | Rank the curated practice paths in `dist/career-paths.mjs`. Projects are examples, independent of current job inventory. |
| Jobs | Compare pasted descriptions, archived roles or current job details. Highlight shared terms, terms to verify and relevant sentences from the student's own examples. Show practice questions. With two or more matches, compare recurring terms and link to the postings. A mention does not prove a requirement. Only the first 6,500 normalized description characters are used from live records. |
| Companies | Retrieve up to four archive records for a topic or the student's profile. Display facts, dates, source links and recorded limitations. The research and forecasts have their original dates. |
| Network | Rank public contacts using listed focus, industry and employer context. Review tailored questions and temporary draft templates. No existing drafts are overwritten. Contact availability and hiring authority are unknown. |
| To-do and Progress | Respect deadlines and priorities before using similarity to break ties. Suggest actions from unfinished leads, profile reminders and practice projects. Review and save through the existing task form. |

Kept authentication, permission checks, progress changes, meeting dates, event expiry, file import and account recovery deterministic. Public entry and the fictional demo retain their existing behavior. Employer searches only run when requested. Search quality is limited by the ten employers, public contact and company snapshots, vocabulary and coverage of the role library. Unsupported searches may return no results.

## Rollout

Apply `supabase/migrations/20261217031812_student_job_preferences.sql` after the three existing migrations before releasing the account UI. The new fields default to empty strings. Existing ownership policies and revision checks remain in force. The previous schema keeps the prior editor choices with limited fields. See [account setup](../../customer-accounts.md).

## Local checks

- `node --test tests/*.test.mjs` passed 111 tests and `python -m unittest research.test_boards` passed two.
- `node tests/account/synthetic-browser.mjs` passed at 1440×900 and 390×844 with synthetic accounts and mocked employer requests, including custom fields, signed-in return links, refresh and explicit sign-out.
- `python tests/account/browser.py` and `python tests/account/refresh_401.py` passed using Chrome, the pinned Supabase SDK and local synthetic services. The latter ran five tests.
- PGlite ran the local auth fixture, all four migrations and `tests/account/rls.sql` in an empty in-memory database. All checks passed.
- A synthetic Python recommendation request with additional preferences returned six confirmed postings. A separate live JavaScript check reached all ten boards and compared six verified matches for recurring terms. The hosted database and production website were untouched.
