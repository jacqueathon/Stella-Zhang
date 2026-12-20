# Shaun Version 52 - Discover local professional vacancy history

Branch shaun/professional-discovery based on 0e4d3544f88268655004d50c3c90365ac0044c00. Exact commit in PR. Both migrations are already applied to HydraStack. No changes to job matching, public forecasts, live data ingestion or existing workflows.

## Operation

HydraStack professional history runs independently at 12:49 UTC. Use the existing hydrastack-collector environment. Manual dispatch previews by default. The HYDRA_PROFESSIONAL_PAUSED variable set to true stops it. Each run checks up to two files. One favours the provider with the most weakly covered employers, with extra weight for zero evidence. A rotating file keeps other sources moving. Failed files remain eligible. The 106-entry manifest is finite. After completion no more files are fetched. Pause or extend it after reviewing new source revisions. Update REV with matching paths and check schemas when adding new Open-Apply data. One file per provider and snapshot date. Review missing or split partitions before relying on counts.

The private professional_coverage view separates professional observations from first publications and early-career reports. Its calendar uses the snapshot day for ATS files and archive-reported listing days for Jobright and LinkedIn. The latter archive's 19 August file date is for provenance only. Repeated IDs are stored once per provider in pro_vacancies and once per sampled date in pro_sightings. Different sources or reposts may describe the same vacancy. Never sum the sources as hires. Dates from surviving listings, creation times, and inferred closures are unsuitable for training verified hiring outcomes. Titles are keyword-classified with one primary category. The exclusions cannot guarantee seniority. Check aliases, especially city-only Ashby labels, before releasing public metrics.

## Sources

- [Open-Apply Jobs by edwarddgao](https://huggingface.co/datasets/edwarddgao/open-apply-jobs/tree/94e9bfca9718d1acbce0b2c1d0c2e29c198866b2). MIT packaging. 2026 weekly-ish Lever and Ashby samples and monthly Greenhouse and SmartRecruiters files where available. Original posted_at can mean created, published, updated or released depending on source and schema. Provider, board slug, apply host, URL path and registered employer must agree. Excludes descriptions.
- [Daily H1B Jobs in Tech by Jobright](https://github.com/jobright-ai/Daily-H1B-Jobs-In-Tech). Pinned 2025 month-end README samples. Role and geographic bias. Never infer sponsorship from membership.
- [LinkedIn Job Postings by Arsh Koneru and contributors](https://www.kaggle.com/datasets/arshkon/linkedin-job-postings), CC BY-SA 4.0. Sample filtered to 2024 by original_listed_time. Retain [attribution and share-alike terms](https://creativecommons.org/licenses/by-sa/4.0/) for any shared adaptation. SHA-256 pinned. No LinkedIn login, live scraping, private profiles or personal contact data used.

## Validation

Ran python3 -m unittest test_daily_history test_professional with DuckDB 1.4.4 (11 passed), parsed workflow YAML and checked each shell step with bash -n. Previewed real Lever 20 April 2026 via fetch (90 matches). Ran the service-only importer in rollback and committed 22 snapshots with duplicate replay checks. 776 sightings, 539 provider-specific IDs across 50 employers. 30 of the initial 34 gaps gained observations. 26 of those 30 have at least one before Q4 2026. Aprio, Complex, [solidcore] and TAE Power Solutions remain unsupported. 306/1140 employer-quarters have some evidence including sightings. Prior evidence remains 209/1140. Job count 5188 and posted_at count 4452 remained unchanged. No live Actions run before merge.

```sql
select provider, observed, matched, added from atlas_metrics.pro_runs order by processed_at desc;
select employer from atlas_metrics.professional_coverage group by employer
having count(reports)+count(surviving)+count(observed_roles)=0;
```
