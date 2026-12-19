# Shaun Version 38 - Isolate daily Workday staging

Branch shaun/daily-workday based on 17b68c3e83ba3514bff02c731b34f3d0519ec1d0. Checkpoint hash in PR.

After merge, workday-daily.yml runs at 22:43 UTC on main. Uses the existing hydrastack-collector environment, separate concurrency and HYDRA_WORKDAY_PAUSED=true kill switch. Manual runs default to tests only. Select collect for a live staging attempt subject to the same cooldowns. No edits to the four-hour workflow, registry, job feed or ranking.

Only the two named OC/LA Workday boards in source_pending with enabled=false are eligible. Paused Edwards must remain untouched unless its owner clears the pause. The active four-hour collector owns enabled verified feeds. Private workday_daily_jobs stores the latest local details per source and requisition. It is not an active jobs list. Review before publication. Never infer closure from missing rows or use staging to auto-enable sources.

One rotating Irvine/Los Angeles page when the queue has room and three detail reads per eligible board, separated by 30 seconds. Recheck a listing after seven days. Full backlog drains over several days. Failure stops the pass, retains prior progress and defers 24/48/96/168 hours or longer for Retry-After. Check workday_daily_state for last status, next_attempt and requests. HTTP 429/503 produce warnings and no immediate retry. A successful workflow alone does not mean records arrived.

Both staging migrations are applied in the listed order. The second uses an advisory lock because the service role has read-only registry access. Service role test inserted a fixture inside a rolled-back transaction and confirmed zero staged rows. Ingram live check HTTP 429 on first request, persisted cooldown. Edwards skipped by policy. Previously captured first pages from both employers parsed 20 records each. Local node --test workday-daily.test.cjs regional.test.cjs extended.test.cjs passed 24 tests. Verify GitHub Actions after merge. Roll back by pausing only this workflow and retaining private staging data.
