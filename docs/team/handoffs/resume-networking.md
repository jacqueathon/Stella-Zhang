# Shaun Version 216 | From résumé review to a conversation

Shaun on `xzacutionar/resume-networking`, based on `4f1537fbc98ea57fa1cd17d466a8afd7bb972aa1`. See the pull request for the published checkpoint.

## Walkthrough

1. In My workspace, add a sample résumé and consent to the import. Use a dated role such as Marketing Communications Executive and a skills section with SQL. Hissy users can also review an existing account or browser copy. A file is optional. People who prefer manual entry can use the same profile fields.
2. Select the role and SQL, add them to the draft and save the workspace. Past roles join Experience and projects. Skills join the existing list. The work duration estimate remains a local preview. Keeping the full résumé text is a separate choice.
3. Open Network, then Priority contacts. Topic buttons narrow both cards and the mind map. Counts cover all available contacts. Search and Saved only can narrow the results further. The Discover people tab has an optional related-role filter and retains dates for past speakers.
4. Open a contact. A role-related question appears alongside the editable note. Prepare talking points, plan a conversation or turn the question into a follow-up task. Existing edited notes and saved plans keep their text. A task still needs an explicit save.
5. In a job or employer view, use Find people. Select a suggested topic for a coffee chat, edit it or restore the prior text. Choosing a different person keeps a manually edited message. Check the recipient before copying.

## Boundaries and limitations

- This uses the existing profile save, job matching inputs and per-file matching consent. Networking reads saved experience and skills. It does not read the résumé vault, store a second profile, submit résumés, send messages or start a people search.
- The topic list uses a small dictionary and role wording. An overlap suggests a useful question. It cannot verify tool use, employment, alumni status, hiring authority, introductions or referrals. Unusual titles, document formatting and ambiguous wording can cause misses or irrelevant topics. Review each suggestion.
- Contact priority adds a modest score only when there is no existing profile overlap. The limits on weak evidence and older sources still apply. This leaves job scoring, event AI consent and worker payloads, lookup fields, weekly search allowances and LinkedIn import storage unchanged.
- No new tables, migrations, environment variables, background processing or scheduler changes are needed. To roll back, revert this PR. User-approved fields already saved remain editable in My workspace.

## Checks

- `npm test` passed 713 tests. `npm run build:account` passed in a disposable copy with local fixture settings.
- Ran all 14 `tests/account/*-browser.mjs` scripts individually with Node and local Chromium, plus `python -B tests/account/browser.py`, `python -B tests/account/refresh_401.py` and `python -B tests/account/progress-browser.py`. Re-ran affected journeys after retaining the company in personalised job tasks and aligning the directory fixture with the bundled recruiter snapshot.
- `node tests/account/resume-networking-browser.mjs` checks consent, selection, profile save and the resulting contacts. `node tests/account/network-profile-browser.mjs` checks filters, questions, drafts, talking points, task and meeting prefill, lookup requests and account isolation. Both passed in Standard and Hissy at 390 and 1360 pixels against source and bundled builds.
- A separate loopback check verified the receipt before a PDF, DOCX or text file was read. All test accounts and messages were fictional.
