# Networking AI V2.0 Autonomous Worker

This optional Windows worker evaluates synthetic networking cases in networking-ai-dev. It has no production task, matching changes, live publication, Git pull or remote command interpreter. It uses the generator from PR #107. Use an isolated checkout in a stable folder. Python 3.10+, Windows PowerShell, local Ollama and an installed local model are required. The default writer is qwen4:35b-a3b and qwen2.5:14b checks its drafts, so install both. See [Jordan’s model selection instructions](JORDAN_INSTRUCTIONS.md#model-selection).

## While locked

From the repository root run only:

    .\collectors\network-worker\Readiness.ps1

Runs three unit suites, both fictional drafts with model review, then the 16 fixture cases locally if smoke passed. No key, cloud upload or scheduled task required. Inspect the two drafts for unsupported assertions. A non-zero exit leaves a failed readiness check. Results are model judgements, not human approval. Never send credential files.

## Owner setup after successful testing

1. Review all readiness results. In the dedicated dev project tntnzmocmlvrbyhvltiz only, with uploader still disabled, apply this folder's development.sql once on top of the existing lab. Never apply fixture.sql to a shared database. V2 defaults to paused.
2. Confirm Jordan's development fingerprint directly. After separate approval use the existing network-lab README instructions for time-limited development pairing and the local development publishable key. Leave the production pilot disabled. Do not install ScheduleLab.ps1 alongside V2.
3. After authorisation, set the V2 switch in the development SQL editor. This alone cannot pair a device.

       update network_lab.worker_policy set enabled=true where singleton;

4. Run a manual supervised cycle from the root. Inspect results before installing the repeating task.

       py -3 .\collectors\network-worker\worker.py tick
       .\collectors\network-worker\ScheduleV2.ps1 -Action Install

The installer requires smoke and authorisation. It refuses a running or enabled legacy lab schedule. No other tasks are modified. The user must remain signed in and awake with network access and Ollama available. Windows policy must permit local scripts. A 15-minute check starts one cycle per local day beginning at 02:00. The first invocation catches up immediately, including the preceding day if before 02:00. No historical backfill. Up to three attempts per window. Missed work resumes using immutable lab run IDs. Submitted errors require inspection and are never overwritten. A model, prompt or challenger change during recovery defers work until the next window. Existing server limits apply. No overlapping scheduled runs. Two-hour evaluation budget, 135-minute task cap.

## Monitoring and recovery

    select * from network_lab.worker_health;
    select * from network_lab.worker_events order by id desc limit 30;
    select * from network_lab.history where prompt_version like 'v2_%' order by started desc;

No health row means no authorised check-in. A stale row means no contact for 35 minutes. A heartbeat indicates worker contact, not GPU readiness. Stage codes include model_error, smoke_failed, incomplete and rollback. At most 5,000 events are retained. A Windows popup and alert.txt flag local failures. No email or messaging integration. Inspect latest.log and daily summaries under %LOCALAPPDATA%\HydraStack\NetworkLab\WorkerV2. For network outages local logs may be the only evidence. Jordan’s paired lab uploader has no calendar expiry.

## Approved prompt releases

Review prompt.json in GitHub. Only a single printable instruction of 10–600 characters is supported. Pin a reviewed 40-character commit and SHA-256 of the exact raw bytes together. Example owner SQL with placeholders:

    update network_lab.worker_policy set revision='<commit>',digest='<sha256>',challenger='adaptive' where singleton;

Choose adaptive, topic, audience or concise. The instruction supplements both baseline and challenger. The worker verifies the pinned file, tests both sample drafts, and falls back to the bundled prompt only after its own smoke succeeds. Null both pins to restore the bundled prompt. Changes apply at the next daily run. No automatic promotion. Executable changes require a separately reviewed checkout update.

## Stop

    update network_lab.worker_policy set enabled=false where singleton;

This pauses V2 at its next check. Revoke the development uploader as described in the lab README to block all lab calls. An in-flight inference may finish. Remove the V2 schedule with the following command. Removal does not terminate an already running process.

    .\collectors\network-worker\ScheduleV2.ps1 -Action Remove

Offline database tests use node collectors/network-worker/check.mjs with @electric-sql/pglite installed outside the app. They create only a disposable database.
