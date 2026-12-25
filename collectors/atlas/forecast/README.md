# Regional hiring wave experiment

The SQL is the source copy of the private Supabase migration atlas_forecast_private_v1. Already installed on HydraStack. Do not run install.sql a second time. No GitHub workflow or frontend consumes these experimental scores.

## Operation

The separate daily job atlas-forecast-private-v1 runs at 16:37 UTC. It rebuilds derived panel rows in a transaction and retains append-only run snapshots. Use the database owner to inspect the most recent run.

```sql
select ran_at,origin,evidence_rows,performance,jsonb_array_length(predictions)
from atlas_forecast.runs order by ran_at desc limit 1;
```

To pause only this job while retaining all results, run `select cron.alter_job(jobid,active:=false) from cron.job where jobname='atlas-forecast-private-v1';`. Set active to true to resume. Run test.sql in an isolated test copy in one transaction. Dependencies include atlas_metrics.pro_vacancies, atlas_metrics.quarter_evidence and pg_cron.

## Interpretation

Each score uses a four-quarter feature history and targets one of the next five quarters after the last closed quarter. A wave requires 10 or more ads, at least 125% of the previous four-quarter median, and two or more ads in each of at least three functions. An absent quarter is unknown. The pooled model uses historical wave frequency smoothed with a Beta(1,1) prior, then partial pooling by the number of volume and breadth thresholds met and by quarter of year. The initial smoothing weights of 10 and 6 are modelling choices. Check sensitivity before use.

The three cohorts are independent.

* reconstructed uses sampled professional postings assigned by reported date, including late discoveries. The retrospective simulation can suffer from look-ahead and survivorship bias.
* timely_sample removes postings first observed after quarter end. Historical archive observation does not prove that HydraStack knew a posting at that time.
* covered uses only complete monitoring periods with one source. Titles are classified using a SQL adaptation of the dashboard rules. Recheck parity when the frontend changes.

For each horizon, training excludes outcomes on or after its forecast origin. The metrics compare the Brier score with the smoothed historical frequency and provide calibration bins. Lower Brier is better. A low score on a small retrospective sample does not establish calibration. Review frozen vintages against actual future coverage, including employer-level errors, before considering publication.

There is no automatic promotion. The public file must only receive separately reviewed, calibrated local-wave-v1 results from complete evidence. All experimental rows remain private. LLM drafts and company news are excluded pending review and point-in-time validation.
