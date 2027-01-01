# Jordan's Networking V5 verification setup

**Disabled by default.** [Windows package](../../../ops/network50/) on branch `codex/networking-v5-jordan`. Use a separate checkout. Windows PowerShell, Python 3.10+ with py launcher, NVIDIA driver tools and local Ollama with qwen2.5:14b are required. No Python packages, admin rights or scheduler changes are needed for operation.

## Copy this whole prompt into Jordan's Codex

```text
I am Jordan. Prepare Networking Verification V5 on my Windows RTX 5070 Ti.
Use https://github.com/jacqueathon/Stella-Zhang.git and check out branch
codex/networking-v5-jordan in a fresh isolated directory. Verify origin and
the PR head, read AGENTS.md and docs/team/handoffs/JORDAN_V5_VERIFICATION_SETUP.md.
Inspect ops/network50 before running anything. Preserve my existing checkouts,
Networking AI, tasks, jobs, credentials, models, Ollama settings and GPU priority.
Do not run other worker readiness scripts. Do not deploy, merge or change V4.2.
Run ops/network50/Setup.ps1 with no arguments in normal Windows PowerShell.
Report the offline tests and every readiness check. Inspect the active primary
task names, schedules and processes against priority.ps1. If any primary is
uncovered, stop before inference and explain the gap. Never bypass an idle gate.
Ask before installing anything or running inference. With my explicit permission
and all checks OK, run Control.ps1 Smoke -AuthorizeInference once on synthetic
data. Check actual output, timing and primary task health. Report any failure
or uncertainty. Do not proceed if the model or primary is unhealthy.
Use only a confirmed V5 Supabase project ref and publishable key for pairing.
Ask me for missing public configuration. Never ask for device or service secrets.
Generate the V5 fingerprint using Setup.ps1, show me only the fingerprint,
and follow the owner section. Require separate owner approval for database
changes and device enablement. If unavailable, leave disabled and report exactly
what the owner needs. Verify Status, then ask me explicitly before starting
the worker with Start -AuthorizeInference in a dedicated terminal. Use only an
isolated synthetic queue first. Verify completion, dashboard, pause, resume and
stop, and check my original Networking task remains healthy. Report the branch,
commit, test results, queue metrics, remaining approvals and rollback path.
Leave stopped unless I explicitly authorize ongoing processing. No automatic
publication or V4.2 imports. Keep all records and credentials out of chat.
```

## Install and check

From ordinary Windows PowerShell in a parent folder with no existing checkout of this name, run

```powershell
git clone --single-branch --branch codex/networking-v5-jordan https://github.com/jacqueathon/Stella-Zhang.git Stella-V5-Jordan
Set-Location Stella-V5-Jordan
git rev-parse HEAD
Set-Location ops\network50
.\Setup.ps1
.\Control.ps1 Check
```

Setup runs offline tests and read-only telemetry. Check exits 2 for WAIT or BLOCKED. Require four OK readings. The gate expects all enabled HydraStack*Network* tasks ready with over five minutes to the next run, at least one known task, no known primary Python process, one 5070 Ti with under 10% utilization and at least 12000 MiB free, exact local model installed and no loaded Ollama model. Confirm custom launchers are covered. Check reads only loopback tags and ps. Leave busy models alone.

Only on Jordan's PC with his explicit approval, run `.\Control.ps1 Smoke -AuthorizeInference`. This sends one fictional example to local Ollama. Record the returned boolean, elapsed seconds and any interruption. A false result can indicate placeholder detection. A valid response alone establishes neither accuracy nor queue readiness. No upload or pairing needed for smoke.

## Pair and provision

1. Use a dedicated Supabase test project. The authorized owner reviews and executes [install.sql](../../../ops/network50/install.sql) once there. It creates private net50 tables with RLS, a disabled device and one token-gated public RPC. Keep net50 out of exposed schemas. Restrict logs and disable request-body capture. Never use a service key or existing device pairing.
2. Confirm the destination with the owner first. Run in Jordan's normal user session. Repeating with identical settings keeps the fingerprint.

```powershell
.\Setup.ps1 -Project (Read-Host '20-character project ref') -Key (Read-Host 'sb_publishable_ key')
```

3. Only the fingerprint goes to the owner through a trusted channel. The random device token stays encrypted at rest with Windows user DPAPI under `%LOCALAPPDATA%\HydraStack\Verification50`. It travels over HTTPS inside the RPC body. The owner confirms the fingerprint and an empty test queue before granting the example one-day pilot.

```sql
select state,count(*) from net50.jobs group by state;
-- Continue only for an empty test queue.
insert into net50.jobs(person,version,payload) values
('fixture-match',1,'{"card":{"Name":"Alex Example","Employer":"Sample Works","Title":"Analyst"},"claims":[{"Name":"Alex Example","Employer":"Sample Works","Title":"Analyst"}]}'),
('fixture-gap',1,'{"card":{"Name":"Alex Example","Employer":"Sample Works","Title":"Analyst"},"claims":[]}')
on conflict do nothing;
update net50.device set fingerprint='<confirmed lowercase hex>',enabled=true,
 expires=now()+interval '1 day' where not enabled returning enabled,expires;
```

## Operate

```powershell
.\Control.ps1 Status
# Only after Jordan authorizes processing. Keep this terminal open.
.\Control.ps1 Start -AuthorizeInference
```

Use a second PowerShell in the same package folder. Execute individually.

```powershell
.\Control.ps1 Dashboard
.\Control.ps1 Pause
.\Control.ps1 Resume
.\Control.ps1 Status
.\Control.ps1 Stop
```

The dashboard is local HTML with a 20-second refresh. Check its timestamp. Status reads current server totals. Expect two done, at least one review, zero dead and no active lease. The owner should see a model tag for the matching fixture and rules for the gap. Review synthetic accuracy separately. Check existing task history and timings before authorizing further work.

```sql
select person,version,state,tries,result,finished from net50.jobs
where person in ('fixture-match','fixture-gap');
```

One foreground instance polls automatically. Pause and Stop are cooperative. Launch only during confirmed idle periods. The client checks primary activity during generation and drops its own request on contention. Ollama may take time to cancel. This is best-effort scheduling without GPU preemption. Never stop Ollama or evict a primary model. After a reboot or crash, check Status and restart explicitly. A three-minute lease outlasts the bounded request. The next claim recovers expired work. Failures back off, three failed attempts quarantine the job, and priority yields refund the attempt. Local errors retry up to five minutes apart. Review dead jobs privately before an owner resets a specific corrected job to ready with tries=0 and due=now().

## Optional V4.2 boundary

[import42.sql](../../../ops/network50/import42.sql) is a manual owner-only adapter with an empty allowlist. Reconfirm the final net42 schema, consent, freshness and processing rights first. It requires co-located schemas. Never copy private records into a test project. For approved IDs it snapshots Name, Employer and Title from the card and up to four recent rights-cleared claims. It deduplicates by person and version. Renew or remove stale snapshots on revocation or version changes before processing. Exact complete agreement permits a model check. Missing, conflicting or malformed evidence routes to review. All results are advisory. No V4.2 queue claims, decisions, publication or write-back. Check version and rights again at human review.

## Recovery and rollback

- WAIT or BLOCKED means inspect task state, permissions, next run, nvidia-smi and local Ollama metadata. Wait for idle. Never change another worker's schedule. If policy blocks scripts use the organization's approved signing process.
- HTTPError means check project, publishable key, RPC installation, fingerprint and expiry. URLError means check connectivity. Never paste tokens or raw HTTP bodies into logs. A stale dashboard can indicate a closed terminal. Check the process before restarting.
- Stop V5 and verify stopped. For immediate remote revocation the owner executes the following. In-flight leases expire. Retain data for review under the project's retention policy.

```sql
update net50.device set enabled=false,fingerprint=null,expires=null;
```

After revocation and exit, archive or remove only the V5 profile directory above for re-pairing. Re-run setup on a reviewed checkout. To retire the test installation after an authorized backup, the owner can drop public.net50_worker(jsonb), then net50.jobs and net50.device, then the empty net50 schema. Avoid CASCADE. No other deployments or schedules need reversal.
