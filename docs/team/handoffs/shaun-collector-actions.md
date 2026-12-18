# Four-hour collection on GitHub Actions

Shaun Version 13 · shaun/collector-actions · base f864c66

The workflow uses the existing collector under collectors/hydrastack and both npm lockfiles. It runs on standard Linux at 00:17, 04:17, 08:17, 12:17, 16:17 and 20:17 UTC. GitHub may delay or skip runs. Watch for schedule suspension after 60 days of public repository inactivity. No Ollama, discovery scans, secrets in files, or raw job data in public logs.

## Cutover

1. Review and merge to main. In Settings → Environments create hydrastack-collector. Restrict deployments to the main branch only and allow unattended runs. Add SUPABASE_URL and SUPABASE_SECRET_KEY as environment secrets for the collector project. Prefer a dedicated backend key. Never commit .env. Keep workflow and main changes under review.
2. Actions → HydraStack job collector → Run workflow on main. Leave Save unchecked. Check employers, selected jobs and failures. This writes no jobs.
3. Once preview succeeds, disable the idle Windows task with `Disable-ScheduledTask -TaskName "HydraStack Job Collector"`. Wait for any current run to finish.
4. In Settings → Secrets and variables → Actions → Variables set the repository variable HYDRA_COLLECTOR_ENABLED to true. Run manually with Save checked or wait for the next schedule. Check the summary and confirm new successful collector_runs with records_written in Supabase. A partial failure can leave successful writes. Inspect before retrying.
5. To roll back, set the variable to false, wait for queued and running cloud jobs to clear and run `Enable-ScheduledTask -TaskName "HydraStack Job Collector"`. Keep local and cloud provider support aligned before switching back.

## Validation

Ran both locked npm installs, node --test checkpoint.test.cjs, actionlint and a mocked preview and save guard. The first hosted run requires merged code and secrets. No changes to employer activation, the site or matching.
