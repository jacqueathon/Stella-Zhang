# Shaun Version 128 | Capacity safeguards

Branch xzacutionar/capacity-safeguards. Base 35678c9f2f3d1df6620252f39cee48ad2b3a1661. See PR for checkpoint.

## Active monitoring

HydraStack already applied the 480 MB migration on 29 December 2026 and upgraded the monitor with `20270101020847_hs_capacity_pro_usage_alert_bands_v2` on 1 January 2027 UTC. Neither needs to run again. The active Pro monitor uses 70%, 80% and 90% of 8 decimal GB. It estimates usage from database and WAL sizes. Check the Supabase dashboard for actual disk usage.

The initial installer in `ops/capacity/monitor.sql` sets up the older 480 MB reminder on a new database. The historical migration skips that reminder if the newer Pro meter exists. The existing daily schedule at 05:57 UTC and optional delivery route stay unchanged. Read `hs_capacity.daily` and `hs_capacity.alerts` as an owner.

Database size alone no longer stops ingestion. Source cooldowns, validation, rate limits, concurrency and manual pause controls remain in place.

## Staging

Run python3 -B -m unittest -v in ops/capacity. Five offline tests exercise round trips, changed and removed rows, corrupt archive detection, partial capture rollback and build decisions. The Vercel skip rule only ignores documentation or operations changes with a known previous ancestor. Missing history, mixed site changes and unknown paths build normally. Check actual project settings and a mixed preview before merging. Ignored builds may still count as deployments.

Use archive.py only on a private, encrypted operator volume outside source control, with Python 3.10+, psycopg 3 and a read-only libpq service. Set PGSERVICE to that service in a private environment. Run python archive.py capture PRIVATE_PATH then python archive.py verify PRIVATE_PATH. Never put secrets in arguments. Each run scans source metadata in a consistent read-only transaction. Cached text is fetched only on a hash miss. The snapshot includes jobs, job versions, archive bodies and observation references. The archive retains changes and removals. Version leases, retry timers and attempt counters are excluded. No membership tables are queried. No staging file is suitable for publication. This tool does not back up the entire database or independently restore related tables. Keep the referenced state, run and edition tables intact.

## Cutover remains pending

No production rows have been moved. The compressor only reduces the separate copy. Before any cutover measure actual restored bytes and all dependent tables on a private clone, check every row and dependent view, compare collector and worker outputs, plan concurrent change capture and rollback, and get separate review. Never drop a live column based on matching hashes alone. The remaining storage target cannot be credited until measured in the production cluster. Never run a blocking rewrite on active tables. No live service, site cache, scheduled worker or existing cron was replaced.
