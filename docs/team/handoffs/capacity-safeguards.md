# Shaun Version 128 | Capacity safeguards

Branch xzacutionar/capacity-safeguards. Base 35678c9f2f3d1df6620252f39cee48ad2b3a1661. See PR for checkpoint.

## Active monitoring

The production migration `20261229214127_ingestion_warning_only_480mb.sql` supersedes the original thresholds. It has already run on HydraStack. Keep the scheduled daily snapshot at 05:57 UTC. The private monitor records one warning on crossing 480,000,000 bytes in the sum of database sizes. The level is 96 percent of 500 decimal MB. This live total is a planning estimate. Supabase evaluates billing separately. A rapid import can cross the threshold between checks.

No database size threshold blocks ingestion. Source cooldowns, validation, rate limits, concurrency and manual pause controls remain in place. Prior migration files describe historical installations. Apply subsequent migrations in order. Use ops/capacity/monitor.sql only on a new installation.

Read hs_capacity.daily and hs_capacity.alerts as an owner. The optional Discord route remains unconfigured unless the dedicated webhook is present in Vault. No credentials are needed for a SQL capacity check. An independent ChatGPT notification checks the live total every four hours.

## Staging

Run python3 -B -m unittest -v in ops/capacity. Five offline tests exercise round trips, changed and removed rows, corrupt archive detection, partial capture rollback and build decisions. The Vercel skip rule only ignores documentation or operations changes with a known previous ancestor. Missing history, mixed site changes and unknown paths build normally. Check actual project settings and a mixed preview before merging. Ignored builds may still count as deployments.

Use archive.py only on a private, encrypted operator volume outside source control, with Python 3.10+, psycopg 3 and a read-only libpq service. Set PGSERVICE to that service in a private environment. Run python archive.py capture PRIVATE_PATH then python archive.py verify PRIVATE_PATH. Never put secrets in arguments. Each run scans source metadata in a consistent read-only transaction. Cached text is fetched only on a hash miss. The snapshot includes jobs, job versions, archive bodies and observation references. The archive retains changes and removals. Version leases, retry timers and attempt counters are excluded. No membership tables are queried. No staging file is suitable for publication. This tool does not back up the entire database or independently restore related tables. Keep the referenced state, run and edition tables intact.

## Cutover remains pending

No production rows have been moved. The compressor only reduces the separate copy. Before any cutover measure actual restored bytes and all dependent tables on a private clone, check every row and dependent view, compare collector and worker outputs, plan concurrent change capture and rollback, and get separate review. Never drop a live column based on matching hashes alone. The remaining storage target cannot be credited until measured in the production cluster. Never run a blocking rewrite on active tables. No live service, site cache, scheduled worker or existing cron was replaced.
