# Task handoff: Company package

- Contributor / GitHub username: Mike Khant / mikekhant
- Task branch: mike/company-package
- Latest main commit integrated: 24975d5
- Checkpoint label: Mike Version 10 - Add company package with network gate, tailored resumes and interview prep
- Checkpoint commit: see pull request/session message
- Pull request: not opened yet
- Status: local only

## Goal
Let a student target one employer: build a contact there first, then research the company, tailor a resume to each posting, and prepare for the interview.

## Completed
**Jobs & companies → Target a company**, with a card on the home page. Four steps:
1. **Network.** Track people at the company. One person who has agreed to introduce the student to others opens steps 3 and 4. People from an uploaded LinkedIn file, or added contacts, who work there are suggested. Message drafts and to-do steps included.
2. **Company.** Vision, products, revenue, leadership, culture, risks and useful wording, each with its source. Never locked.
3. **Resumes.** One main resume (pasted, or a Word file), then a separate saved version per posting. The page shows where the resume answers each requirement and where it does not, and downloads a Word file. Students can add their own postings.
4. **Interview.** Reported process, then informational, behavioral, technical, and team and culture fit. Each question says whether candidates reported it, a guide listed it, or we wrote it. Each part ends with three questions to ask.

First company: Anduril Industries, strategy and operations, read on 21 Dec 2026.

Files: `dist/company-data.mjs` (research), `dist/company-package.mjs` (rules), `dist/company-view.mjs`, `dist/company-app.mjs`, `dist/company-docx.mjs`, `dist/company-sample.mjs` (made-up resumes), `dist/company-package.css`, `tests/company-package.test.mjs`; hooks in `dist/app.mjs`; two saved fields in `dist/workspace-backup.mjs`.

## Decisions
- **No AI service.** Tailoring moves the student's bullets and skills so the best match comes first. It never writes, changes or removes a word. Gaps are listed, with a reminder to add only what is true.
- **The lock** is Mike's product decision: at least one person willing to introduce the student. The page says to apply on the employer's site if a posting is about to close.
- **No match percentage.** Counts are shown instead ("6 of 8 shown"), because the rules compare words and are not a hiring score.
- **Past postings** are listed last and used, with a notice, when nothing open is on file.
- Everything stays in the browser workspace. No database change.
- To add a company, add an object to `companyPackages`. The page shows the first one; a chooser is needed once there are two.

## Validation
- `node --test tests/company-package.test.mjs`: 14 tests, 14 pass.
- `node --test tests/*.test.mjs`: 162 tests, 156 pass, 6 fail. The same 6 fail on `main` (24975d5) and are fixed by `mike/fix-stale-tests`.
- Headless Chrome, demo profile Maya: 28 checks pass. Signed-in dashboard with stand-in services: 7 checks pass. 0 JavaScript errors.
- Not tested: real accounts on Supabase, and Word files made by many different programs.

## Remaining work
- Recheck that postings are open and refresh the research before a demo. Some facts were read from search extracts, not full pages.
- PDF resumes must be pasted as text.

## Conflicts or questions
Does the team agree with locking resumes and interview prep behind one introduction?

## Local work
None.
