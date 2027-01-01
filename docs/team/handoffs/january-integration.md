# Shaun Version 215 | Optional résumé and dashboard integration

Shaun, branch `xzacutionar/january-integration`, based on `415edb6a6dabe8efbbce48a2f9732be6a39c5480`. The integration PR records the exact checkpoint. Each reconciled merge keeps the original branch head as a parent.

## Decisions

| PR | Head | What reaches main |
| --- | --- | --- |
| #221 | `47fad12` | Remove obsolete database size stops from ingestion. Keep cooldowns, rate limits and manual controls. Skip the 480 MB warning on replay when the Pro meter exists. |
| #244 | `887fe74` | Keep the same career guidance in the guest and member banners. |
| #249 | `742f6d1` | Simplify Progress search and retain the current dashboard guide. |
| #250 | `9300685` | Link Up Next to the right task and saved job across updates. |
| #172 | `4ae5a6b` | Include the disabled reader and retain current job overviews. |
| #173 | `1ac38eb` | Track the existing private publication schema and its tests. |
| #174 | `c780dc8` | Include the opt-in and role picker code with the browser launch switch off. |
| #222 | `26f8ba3` | Let users skip the résumé and questionnaire. Offer a local work history estimate after consent and show eight working styles from existing answers. |

For #222 the team's latest decision supersedes the original registration gate. Each new file still needs explicit consent. A signed-in session must record that choice before reading the file. No new contact extraction, staff insights table, personality record or ranking changes are included. See [the upload handoff](mike-upload-resume.md) for what users can save separately.

## Deployment

No live SQL, new environment variables, worker changes or schedule changes are needed. The hosted V11 enrolment and serving settings were both active during read-only verification. Leave them unchanged. Keep `v11Enabled` false pending separate approval. The hosted Pro alerts use 70%, 80% and 90% bands with one daily schedule. The older installation SQL is historical.

## Verification

- `npm test` passed all 700 tests. Updated the dashboard test fixtures to match the existing persistent guide.
- `npm run build:account` passed with local settings. In a disposable build, `node tests/account/<name>-browser.mjs` passed for matching-consent, hissy-profile, company-insights, connected-role, progress-board and up-next.
- `python -B tests/account/browser.py`, `python -B tests/account/refresh_401.py` and `node tests/account/synthetic-browser.mjs` passed with local accounts. Desktop and mobile checks covered skipping a résumé and separate receipts for different accounts.
- All 12 scripts matching `tests/account/*-browser.mjs` passed individually with Node against source. `python -B tests/account/progress-browser.py` also passed after updating module paths and menu selectors. Two isolated browser stores covered automatic sync, pause across reload and resumed updates.
- A loopback SDK test checked the order of consent and file reads with synthetic PDF, DOCX and TXT files. Disposable PostgreSQL checks passed for matching consent and replay of the historical warning after the Pro upgrade.
- `python -B -m unittest -v` in `ops/capacity`, `ops/hydra-evidence` and `collectors/hydrastack/recovery` passed 18 tests in total.

Verify the preview and production commit identities on Vercel. To roll back the combined web changes, revert the integration PR through a reviewed branch. No database rollback is required.
