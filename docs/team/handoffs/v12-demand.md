# V12 Jobs on demand

Shaun · xzacutionar/v12-on-demand · main 107f5bf

This standalone change takes the place of pending Jobs UI patches #172 and #174. Do not stack them. The installed V11 store remains the source for explicitly released shared summaries. Only exact active postings qualify. Otherwise use the existing evidence rules for a brief interpretation. The separately installed V12 migration is disabled initially. Do not replay on the hosted project.

## Before activation

1. Keep bulk generation paused. Run node --test tests/job-*.test.mjs, python -m unittest discover -s ops/z12 -p 'test_worker.py' and execute the output of python ops/z12/test.py as a single SQL script in an isolated Supabase test environment.
2. On the Ollama PC run py -3 -I ops/z12/worker.py --smoke. This fictional test needs no database. Check the three models and context size. Oversize input is held rather than truncated.
3. Provision a dedicated restricted login inheriting only z12_runner plus normal database connection rights. This is a separate operator step. Configure a local libpq service named z12_worker with a trusted root certificate, session pooler or direct connection and secure local credential storage. Never use owner credentials or commit configuration. The worker uses psycopg 3. No login was created by the migration.
4. Verify an isolated signed-in preview including opt-in disclosure, Save only, request twice, account change, cancelling during a lease, expiry, My progress, contacts, forecasts and Apply now. In staging only set accepting true on z12_private.control. Run worker.py once for a fictional queued case. Review exact source and report before calling z12_private.review(candidate_uuid, true) as an authorised operator. Use false to hold. No automatic publication.
5. After release approval and pairing, use --watch for foreground processing. No scheduled task is installed. Disable accepting to prevent requests and new claims. An active lease can still submit for review. Removing a saved lead is separate from report cancellation. Cancel the report in My progress before removing the lead.

## Limits

Requests use saved skills, focus, goals, the complete posting and the approved shared overview where available. No raw résumé file or full profile is transmitted. Free text may contain personal information. Only use a trusted worker. No more than ten unresolved fresh requests per user. Leases expire after ten minutes with up to three attempts. One active record per owner and job. Changed evidence, posting or workspace revision invalidates access. Seven-day expiry limits visibility, it does not purge data. Before opening to users establish a purge policy for expired records. No background cleaners or changes to other automations.
