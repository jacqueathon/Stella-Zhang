# Shaun Version 48 - Backfill verified publication history

Branch shaun/history-backfill based on e0e75f9c92174256338ca47a38f05f987a62e802. Checkpoint SHA in the PR. Incorporated #71 before publishing. No changes to the browser, ranking, four-hour collector, daily workflows or frozen role-history.json.

Both migrations and the intervening one-off data load were applied to HydraStack on 19 December 2026. Do not replay them in production. The cohort migration snapshots the feed when run. A later copy cannot reconstruct the original cohort from a changed feed.

## Evidence rules

All 95 live employers were checked against the enabled registry. The 51 Greenhouse boards expose first_published. Store the full offset-aware instant only where the active employer, registered board, exact title, URL and provider ID match uniquely, the date precedes discovery and posted_at is null. For Figma's missing IDs require the same numeric ID in the exact board URL. Normalise the HTTP scheme for legacy Greenhouse URLs. Of these matches, 2,850 also agreed with the earlier board_dates.csv day. Do not impute from a surviving ad's last update.

Lever createdAt and SmartRecruiters releasedDate are separate evidence. Ashby returned 403 for 13 boards. No bypass or invented timestamps. Archive rows come from Atlas-History-2025-2026.zip archive.csv joined to sources.csv by repository and commit, restricted to exact live company names. See the history README for sampling limitations. Keep individual archive IDs, including possible reposts. Never sum sources or infer hires, closure, zero demand or calibrated odds from missing data.

## Checks and use

Ran the load inside BEGIN with ROLLBACK before committing, then repeated in rollback after commit. The repeat held at 4,865 board records and 292 archive reports across 26 employers. Verified all 4,452 applied instants against jobs. The ordered checksum of every jobs field except posted_at was unchanged across all 5,188 rows. Version count stayed 5,438. The 95-employer baseline holds 5,181 observations. Figma had no scan summary. 19 existing records had recorded last observation slightly before discovery. These values were left untouched.

Use the private views from an authorised SQL session. history_coverage follows live membership. history_quarters is the fixed 2025–26 cohort with local board quarters and archive-reported calendar dates. Missing cells are unknown. First observations include the initial inventory. The sample is biased towards surviving listings and early-career ads. Q4 2026 is partial. No automatic refresh of publication dates was added.

```sql
select count(*), count(distinct employer), sum(first_observations),
 count(*) filter(where first_published is not null or archive_reports is not null)
from atlas_metrics.history_quarters;
-- 760, 95, 5181, 181
select count(*) from atlas_metrics.board_evidence e left join public.jobs j on j.id=e.job_id
where e.applied and j.posted_at is distinct from e.event_at;
-- 0 at import
```
