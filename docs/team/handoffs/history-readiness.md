# Shaun Version 100 - Historical coverage and offline benchmarks

Shaun · xzacutionar/history-readiness · base a87143a · commit in PR

## Release state

Migration 20261226184821 applied on HydraStack. Do not replay. The existing reader gate remains in place. The archive panel covers all enabled sources and forecast targets. This does not enrol new targets in the production forecast model. The private employer register retains past keys. Future enabled employers appear automatically and register on an approved import. Prior evidence stays intact. No new scheduled jobs or queue access. No licensed data received.

## Operator procedure

Keep exports and outputs outside Git. Confirm storage, modelling, retention, operator and display rights first. Use a protected operator connection via HS_VAULT_DSN and psycopg 3 for database modes. From collectors/hydrastack/history use the following commands in order, replacing FILE with a private path.

1. python import_licensed_counts.py FILE validates offline. UTF-8 header employer,quarter_start,postings,scope,export_ref or use month_start instead of quarter_start. ISO period starts from January 2022. Only closed quarters. Use one geography and filter definition per scope and a non-sensitive export ID per revision. Only sum monthly new posting counts if each posting belongs to one month. Never sum active inventory. Include explicit zeros, no imputed missing months. All three months must be present.
2. python import_licensed_counts.py FILE --check-roster checks live names read-only. Only case and whitespace differences resolve automatically. Verify subsidiaries, aliases and provider IDs manually. Use canonical names for offline evaluation.
3. Only after approval use python import_licensed_counts.py FILE --approved-import. One transaction. Identical repeats are skipped. Changed counts under the same reference abort the transaction. Use a distinct reference for a verified revision. Save all original export vintages separately under permitted retention rules. Check Forecast pipeline → Historical collection → Employer coverage on the next refresh. Missing dated ad evidence and licensed quarter presence are independent.
4. For the offline benchmark use python history_backtest.py FILE with one reviewed revision per employer, scope and quarter. Keep output private. This is retrospective and assumes a clean series. Reconstruct as-of release vintages before prospective decisions. Report 2025 and 2026 separately. Each fold requires eight contiguous prior quarters plus a measured outcome. Compare two-year seasonal mean to last quarter by mean absolute error. A posting wave requires both five extra posts and 25% growth over the previous quarter. Compare smoothed same-quarter frequency against the previous seven transitions by Brier score. Lower scores are better. Sparse coverage, changing sources or late releases can distort results. Do not convert missing quarters to zero or add licensed totals to scraped ads. No published forecast changes.

Tests from repo root — python tests/test_history_readiness.py and node --test tests/forecast-console.test.mjs tests/history-coverage.test.mjs. Verify the signed-in panel after merge. For rollback revert the UI first. Preserve private rows and employer keys. Never reinstate the old target-only foreign key while other employers have imports.

## Public data experiments

- https://api.usaspending.gov/docs/endpoints — bind contractors by reviewed recipient IDs. Aggregate new obligations and deobligations by quarter, location and first public availability. Test incremental prediction over a last-quarter baseline, starting with defence employers. Allow for reporting delays.
- https://www.bls.gov/cew/data-overview.htm — county and industry employment trends as controls. Preserve suppression flags and release dates. Credit BLS.
- https://www.census.gov/help/topics/faq.where-can-i-access-the-qwi-through-the-led-partnership.html — local industry hires as a secondary benchmark. Respect publication lags and suppression.
- https://www.sec.gov/search-filings/edgar-application-programming-interfaces — use bulk Company Facts for structured financial signals alongside existing filings. Map issuers by CIK, preserve filed dates and revisions.
- https://nlxresearchhub.org/data-access — new requests on hold pending 2027 access changes. Verify licence and deduplicate location mirrors before any use.

Review terms and attribution per source before integration. Keep signals separate from job records. Aggregate large downloads outside the production database. Run an out-of-time comparison on the same employers and periods before enabling any signal.
