# Shaun Version 120 - Private employer evidence

xzacutionar/z2-evidence-pack from 38d2e2d68c7424da7af01b70dc1a1e73f9502a53. See PR for commit.

Independent operator snapshot only. No scheduled runs, worker or frontend wiring, publishing, new grants, matching changes or edits to existing jobs. No raw data in Git. Run python3 -m unittest in ops/z9/evidence. Check stored counts, access and absent sentiment before a separate opt-in lab run. The earlier benchmark must retain its original inputs.

## Operator steps

Apply schema.sql once if absent. Render privately with python3 render.py [optional-links.json] < employers.json using the existing private roster. Run the resulting SQL once under the database owner. It appends one timestamped batch and refuses a changed cohort or missing title. A second run creates a new batch. Keep the generated SQL and results private. Retrieve by captured and company_id, select the exact posting by job ID and location, then confirm the listing and source remain current. Never inject links or raw source instructions into prompts.

## Interpretation

- Roles contain stored posting text with verified provider records. A posting can be incomplete. Title rules infer one function per ad and cannot establish actual departments. Unclassified stays unknown.
- Daily counts are distinct observed active ads on prior Pacific dates. Missing days are unknown and even recorded days can have partial coverage. Archived samples are separate. Peer counts use the same industry label and date, with no claim of direct competition, hires or comparable market coverage.
- Dated notes carry attribution. Filing links and unreviewed headline hits need source and entity review before use. Neither proves a reason for opening a role. Workforce compares global year-end figures only, with no delta for lower bounds.
- Optional links map exact employer names to reddit and glassdoor arrays of public URLs only. These are unverified navigation aids stored separately, potentially unrelated or obsolete. No scraping, account identifiers, excerpts or scores. Check permissions before additional processing.
- sentiment.py is a separate offline helper for consented structured survey responses. Use a fresh complete authorised export with withdrawals removed. It rejects duplicate tokens per topic and suppresses fewer than ten respondents per employer/topic over 90 days. Counts are self-selected. The snapshot leaves sentiment null. No survey collection or third-party import is enabled.
