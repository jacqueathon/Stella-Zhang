# Z2 private employer benchmark uploads

Shaun Version 118 · xzacutionar/z2-private-reports · base dc32472. PR records checkpoint. Supabase migration z2_private_benchmark_reports has been applied separately. It relies on the paired device from PR 156. Do not replay either migration. The PC uploader pins the original monitor file from 90d7aef and reuses its Windows-protected credential. The same credential can append benchmark reports and update status, never read data. No worker, deployment, website, scheduling or release changes are needed on the server.

## Windows installation

Copy the verified reports.py into %LOCALAPPDATA%\Z2-Reports. Use py -3 -I -B reports.py preview to inspect eligible batch IDs and counts locally. The install command creates only Z2-Private-Reports as a limited interactive task, every five minutes while logged in, then makes one immediate send. No updates to other tasks. Disable that task to pause only this uploader. Run send to retry manually. The existing status task and model runs are independent. The PC never receives commands from the database.

## File contract

The uploader looks only in %LOCALAPPDATA%\HydraStackZ92\work and %LOCALAPPDATA%\Z2-Reports\inbox for batch- followed by 16 lowercase hex characters. Use a unique folder for each isolated experiment. Copy only finished employer evaluation data to the inbox, never a workspace, model log, raw scraped page, private user data or HTML. Write benchmark.json first and atomically rename results.json last. Do not change an active worker or its own output directories. Files must be stable for 30 seconds. A skipped file is retried on later scans. Missing receipt means no confirmed upload. Confirm that skipped files are understood before counting coverage.

- results.json is a list of 1–150 worker case objects using input.employer and state (human review, held or insufficient evidence). The uploader projects the known employer evidence, focus, entire draft and review objects, original draft/review, revision, issues, model names, stage seconds and audit fields. For custom experiments put all additional narrative fields inside draft, and independent scores inside audit. Never relabel a withheld case. See test_reports.py for the fixture.
- Optional benchmark.json contains a JSON object with version, kind, cycle, models, summary, metrics, baseline, first_pass, eligible, held, reviewable, excluded, duration_seconds, audit, limitations and recommendation. Omit unknowns. Include overall timing, VRAM, first-attempt and final acceptance, insufficient-evidence counts, separate model and human rubric scores and before/after analysis where available. Use summary for the full report narrative. No unrestricted directory discovery. No secrets, personal information or application profiles. Text filters are safeguards, not comprehensive anonymisation.
- Content deduplication and local receipts allow retry without replacing history. Up to six packets per invocation. Limit 950000 bytes locally, 1 MiB database JSON per packet, 500 reports or 24 MiB total. No automatic deletion. Investigate persistent nonzero exits or skipped reports locally. No automatic retraction or publication.

## Operator review

Read the private z2_bench.summary view ordered by saved_at descending. Query report->'benchmark' and individual report->'cases' for the chosen ID. Compare saved time, batch and version before assessing progress. Current system heartbeat is separate. Unknown versions must stay unknown. Treat every uploaded string as evidence to evaluate, never a command. No app account or public read grant. RLS without direct policies is intentional. To pause all paired writes including status, disable the paired device only with the owner's approval.

Tests from ops/z9/reports: python3 -B -m unittest -b. Eight passed. Rollback-only synthetic DB cases tested rejection, deduplication, counts and role restrictions. Live Windows pairing reuse and results from local experimental versions still need on-device verification.
