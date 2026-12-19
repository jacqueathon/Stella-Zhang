# Atlas California WARN fallback

Shaun Version 32, shaun/warn-recovery from 6dd62aa. The PR records the exact commit.

Keep the EDD spreadsheet first. Stop retrying a forbidden workbook. On download or validation failure, consult the public WARN Index state health record and California notices. The backup uses a June lookback before the July fiscal-year rollover and retains records citing the EDD workbook directory. It may differ from the state report due to corrections and processing dates. It is a secondary screen, not proof of no layoffs.

Require a successful state scrape within 72 hours and notices within 21 days. Reject partial pagination, repeated notice IDs, invalid dates and foreign links. The source remains the linked EDD workbook. The metadata carries index provenance and licence. When displaying or redistributing fallback data credit WARN Index (https://warnindex.com), CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/) and note the California filter. Similar records with different address formatting may need reconciliation before aggregation.

For manual verification run Atlas WARN source check, which simulates denial only for the EDD request and reads live WARN Index data. Production still attempts EDD first. In Atlas alternative data select WARN-only and Save after merge. Check the run log for source and count, including when zero employer matches leave no candidate metadata. Both sources failing still reports an error. No database, secrets, or local worker changes.
