# Shaun Version 50 - Discover historical ads independently

Branch shaun/daily-history-discovery from 378e963eecc03a50221946178330abc51793893a. See PR for checkpoint. Includes incoming #74. No edits to either collector schedule, live listings, matching, website or models. The private migration is already installed in HydraStack. Do not replay it.

## Operations

The history workflow runs at 11:37 UTC every day on main. Reuses the hydrastack-collector environment and its SUPABASE_URL and SUPABASE_SECRET_KEY. Manual runs preview by default. Select save to import. Set HYDRA_HISTORY_PAUSED=true to pause this workflow alone. A failed archive fetch does not mark its slot complete. Other slots run before the final nonzero exit. Inspect GitHub summaries and atlas_metrics.history_snapshots. Once all 72 month-end slots are recorded there are no more archive requests. The daily job will still check Supabase until paused.

The fixed 95-employer cohort comes from the December baseline. One shared snapshot covers all employers. The first two slots maximise summed missing-quarter weights 1/(1+covered quarters)^2. Two rotating slots prevent repeated failures from blocking other months. Each archive can contain older entries. Attribute them to the reported day and retain the exact commit. Match normalised employer names with reviewed aliases and a fixed OC/LA city list from daily-discovery.cjs. Only archive IDs and HTTPS ads dated from 2024 to the snapshot date (no later than 2026) qualify.

Evidence links use https://github.com/SimplifyJobs/{repository}/blob/{revision}/.github/scripts/listings.json and archive_id. Normalised URLs, archive IDs and title/date/location duplicates are suppressed. This can hide reposts and some duplicates may remain. Keep archive counts separate from surviving board ads. Dates are archive reports, not verified publication dates or hires. Never treat unknowns as zero, sum sources, or publish forecasts from this sample alone.

## Verification

Ran python3 -m unittest test_daily_history (5 passed), YAML parsing and bash -n on the workflow step. Tested the actual extraction on 24 pinned snapshots in snapshots.csv and four additional monthly GitHub snapshots. Exercised the service-role RPC in rollback, repeated every batch and checked idempotency before committing. No GitHub-hosted run until merge.

28 snapshots including two partial December snapshots. 23 net additions across six employers, 292 to 315 archive ads. The 2024–26 grid went from 200 to 209 of 1,140 cells with archive or first-publication evidence. 34 employers still have neither. Original 2025–26 metric moved from 181 to 186 of 760. Live jobs remained at 5,188 with 4,452 publication dates and the same checksum of non-publication fields. No public access for the RPCs.

```sql
select employer, count(*) filter (where reports is not null or surviving is not null) as supported
from atlas_metrics.discovery_coverage group by employer order by supported, employer;

select repository, cutoff, observed, matched, added, processed_at
from atlas_metrics.history_snapshots order by processed_at desc;
```
