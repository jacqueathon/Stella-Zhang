# Optional résumé review and career styles

Mike Khant’s [PR #222](https://github.com/jacqueathon/Stella-Zhang/pull/222) on `mike/upload-resume` supplied the work history rules and the eight career styles. This integration adapts Mike Version 11 to the team’s optional upload decision and the account flow on `415edb6`.

## How it works

- A new user can register, finish the workspace and take the questionnaire without a file. The single profile picker accepts the existing PDF, DOCX and text formats in Standard and Hissy. [PR #236](https://github.com/jacqueathon/Stella-Zhang/pull/236) already incorporated the local PDF reader.
- Each new file still requires the matching permission prompt. The signed-in account must record consent successfully before any file read. Cancellation leaves the prior draft intact.
- A dated work section can produce a local estimate of total experience, recent roles, industries and links to the current career targets. The estimate counts overlapping dates once. English headings, keywords and date formats can miss or misclassify entries, especially in multi-column files.
- The estimate has no form controls, network calls or storage. Education and project choices still require the user to select, apply and save them. In Hissy, **Save as main résumé** separately saves the reviewed résumé text, which can contain personal information.
- The optional questionnaire goes directly to sixteen questions. The results and home card derive one of eight working styles from the existing answers. Earlier **About you** details remain editable. Existing answer sync, scores and job, networking and event ranking algorithms are unchanged.

## Scope decisions

The original registration gate, staff-facing customer insights table, contact and location extraction, separate personality record and ranking adjustments are outside this integration. No migration or credentials are required for these changes. The original proposals remain in PR #222 for any future review.

## Checks

The local integration checkout used synthetic data and had 194 available Node tests. All passed with `npm test`. A clean copy built with `npm run build:account` and the local fixture configuration. The following checks passed with `CHROMIUM_PATH` set to the test browser.

- `node tests/account/hissy-profile-browser.mjs` covered consent failure and cancellation, the work estimate in both themes, explicit save, retry, refresh and account isolation.
- `node tests/account/matching-consent-browser.mjs` covered optional marketing, sign-in and consent before both demo file reads.
- `python tests/account/browser.py` covered onboarding without a file, desktop and mobile layouts, account recovery and session changes.
- A separate offline demo run completed all sixteen questions without a résumé or contact form and showed a working style.

No live account, deployment or database was changed by these checks.
