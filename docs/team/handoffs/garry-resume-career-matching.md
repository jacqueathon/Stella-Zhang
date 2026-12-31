# Résumé review and matching in My matches

Garry Chilton (@garrychilton), `garry/resume-career-matching`, [PR #229](https://github.com/jacqueathon/Stella-Zhang/pull/229). Garry Version 21, based on `main` at `f248eea`. See the PR for the checkpoint hash. Follows Garry Version 13 (`80ed258`).

## What changed

- The existing school picker reviews text (.txt) and Word (.docx) files on the device. It sets its own labels so the same picker works inside #236's optional profile section and the current workspace. It keeps the pasted-school lookup. Students can edit, check and add school, degree and project suggestions to the existing draft, or skip them. No preselection or automatic skill extraction. The separate manual skill helper stays available.
- A successful review fills only empty education fields and appends distinct confirmed projects within the form limits. Nothing is written until Save workspace. A replacement file or account reset clears pending results. Scans and unconventional headings can require manual entry.
- Preserve #220's board selection, verified shortlist, career-stage checks, skill weighting and interview evidence. Only related jobs can receive up to 3.25 points for title and industry evidence. Do not request total years or score duration. Keep the signed-in owner filter, profile isolation, abort signal, stale-session protection and original ranking fallback. Contact data and private notes stay out of job requests.
- #222 (`26f8ba3`) separately owns sign-up uploads, customer insights, their migration and disclosure. This branch targets main. The shared PDF/Word upload connection was tested locally with #222 and is held separately until its upload code lands. Recheck against the merged version before connecting it. Do not import the other PR into this branch or ask students to upload twice.

## Efficiency and verification

Reuse the school picker, school aliases, Word reader, profile validation, workspace save and existing job encoder. The tailoring parser treats the first block as a header and can mistake degree abbreviations for headings. The review reads only bounded sections and offers at most three schools, three degrees and five projects. Load review code on file selection, discard stale work and defer the history vector until the first concrete match. Removed the years query, threshold matcher and bonus. Existing form styles remain shared.

Run `node --test tests/*.test.mjs` and `npm run build:account` with fixture settings. Local checks passed in the standalone branch and a disposable #222 integration, with synthetic accounts only. In the integrated browser fixture, the upload read one file, loaded one additional local review module (~3 KB gzip), and issued no extra account or board requests. Check keyboard selection, skip, edits, replacement, persistence and narrow layouts in both themes. Real migrated staging access remains unverified.

Against main, application +285 / −14 / net +271, tests +248 / −0 / net +248, documentation +18 / −0 / net +18. No other or binary changes.
