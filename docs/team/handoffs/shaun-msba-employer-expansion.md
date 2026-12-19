# Shaun Version 37 - Expand MSBA employer and regional H-1B coverage

Branch shaun/msba-employer-expansion based on b64d06d3039d1e57da72b88b67aee73c66ab3695. Checkpoint SHA in PR.

Production migration supabase/migrations/20261219212827_msba_regional_boards.sql applied. The four-hour collector reads the registry. Four new active feeds bring it to 101 enabled sources. The first load used public board responses, existing classifications and hashes, insert-only URL handling, source attribution and snapshots. All 52 new postings returned job details under the authenticated role. The regional new-employment filter grew from 1,489 listings at 18 brands to 1,551 at 24. Counts change over time.

[UCI Merage employment report](https://merage.uci.edu/_files/documents/career-center/Employment-Report_compiled_2025_v2.pdf) lists Red Bull and TCL North America on page 18 and Experian on pages 61 and 81. These are historical employer names. They do not identify which graduate, division, job or visa was involved. Only the petitioner names in the migration are counted. Do not infer sponsorship of an opening.

| Employer | New employment approvals FY2024–26 | Listings | Basis |
| --- | ---: | ---: | --- |
| Experian | 26 | 7 | MSBA 2022, 2023. Experian Information Solutions only |
| Red Bull | 6 | 34 | MSBA 2025. Red Bull North America only |
| TCL North America | 1 | 6 | MSBA 2025. Existing board, explicit DBA |
| MediaAlpha | 3 | 4 | Existing board, explicit DBA |
| AXS | 4 | 9 | LA regional employer |
| Saviynt | 29 | 2 | El Segundo regional employer |

Edwards Lifesciences and Ingram Micro appear in the UCI report and have 32 and 58 new employment approvals respectively. Both Workday feeds remain disabled after 429s during detail checks. Workday returned zero totals on subsequent pages. Retain the first total and slow requests. After merge test the pending boards using --preview-extended before considering activation. No automatic retries on denial. Keep the 120-minute workflow budget in mind. No new credentials or changes to ranking.

Ran node --test extended.test.cjs regional.test.cjs in collectors/hydrastack (18 passed) and node --test tests/*.test.mjs in the task workspace (28 targeted tests passed). Verified search results through authenticated Supabase queries. Full scheduled GitHub collection still needs observation. For rollback pause the four feeds, restore the preceding summary function and keep all historical records.
