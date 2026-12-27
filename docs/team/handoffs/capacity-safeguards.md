# Shaun Version 128 | Capacity safeguards

Branch xzacutionar/capacity-safeguards. Base 35678c9f2f3d1df6620252f39cee48ad2b3a1661. See PR for checkpoint.

## Active monitoring

The production migration hs_private_capacity_daily_v1 already installed ops/capacity/monitor.sql. Do not apply twice. Daily at 05:57 UTC it caches aggregate database sizes and reads a recent historical comparison from hs_guard.health. Read hs_capacity.daily and hs_capacity.alerts with an owner connection. The 320 million byte warning covers the application's 325 million byte guard. The 70%, 80% and 90% levels use the full cluster, measured against 500 MiB. Sampling is daily, so sudden growth can outrun warnings. No collector thresholds changed.

Discord delivery requires a new dedicated incoming webhook saved directly in Supabase Vault under hs_capacity_discord_v1. Never paste credentials in Git, logs or chat. Rotate any previously exposed webhook. Once configured, select hs_capacity.sample() can queue a pending alert less than two calendar days old. A request ID confirms queueing only. Check net._http_response status_code by ID promptly. No automatic retries or historical alert flood. To pause only the new job use select cron.unschedule('hs-capacity-daily-v1'). Preserve the samples.

## Staging

Run python3 -B -m unittest -v in ops/capacity. Five offline tests exercise round trips, changed and removed rows, corrupt archive detection, partial capture rollback and build decisions. The Vercel skip rule only ignores documentation or operations changes with a known previous ancestor. Missing history, mixed site changes and unknown paths build normally. Check actual project settings and a mixed preview before merging. Ignored builds may still count as deployments.

Use archive.py only on a private, encrypted operator volume outside source control, with Python 3.10+, psycopg 3 and a read-only libpq service. Set PGSERVICE to that service in a private environment. Run python archive.py capture PRIVATE_PATH then python archive.py verify PRIVATE_PATH. Never put secrets in arguments. Each run scans source metadata in a consistent read-only transaction. Cached text is fetched only on a hash miss. The snapshot includes jobs, job versions, archive bodies and observation references. The archive retains changes and removals. Version leases, retry timers and attempt counters are excluded. No membership tables are queried. No staging file is suitable for publication. This tool does not back up the entire database or independently restore related tables. Keep the referenced state, run and edition tables intact.

## Cutover remains pending

No production rows have been moved. The compressor only reduces the separate copy. Before any cutover measure actual restored bytes and all dependent tables on a private clone, check every row and dependent view, compare collector and worker outputs, plan concurrent change capture and rollback, and get separate review. Never drop a live column based on matching hashes alone. The remaining storage target cannot be credited until measured in the production cluster. Never run a blocking rewrite on active tables. No live service, site cache, scheduled worker or existing cron was replaced.
