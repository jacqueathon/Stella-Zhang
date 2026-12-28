# Jordan’s limited networking trial

The new worker only processes the curated public programme and a synthetic selection. It has no path to publish drafts, administer the database or read member jobs through its device credential. The member plan, client flag and shared master switch stay disabled. The existing A4 plan works independently.

## Setup

The migration in supabase/migrations/20261224221214_network_plan_and_locked_jordan_trial.sql requires distributed-ai/queue.sql. It is already applied to HydraStack. Never repeat it on the live project. From a checkout with Node 22+, run node collectors/network-plan/catalog.mjs in an empty working directory using the appropriate path. Review catalog.sql and trials.sql before loading them in that order. The first creates the shared event records, the second selects just these eight programmes for a separate trial. Recheck the fixed synthetic profile mapping before changing the snapshot. For the local PostgreSQL test install @electric-sql/pglite outside the application and run node collectors/network-plan/check-db.mjs.

The distribution includes the project’s public publishable key in publishable.txt, beside nightly.py. It supplies no device authorisation. Do not commit it or use a service key. Device pairing generates a 256-bit local credential stored under the Windows account using DPAPI. Only the SHA-256 fingerprint should leave the PC during pairing. Confirm the fingerprint directly with Jordan. The launcher transmits the credential to the project RPC over HTTPS for authorised runs. The worker reads one leased ticket at a time and submits short drafts for manual review. Never print request bodies or tokens.

## Owner only

After confirming Jordan's fingerprint and the revised two-output smoke check, use the following once in the owner SQL console with the placeholder replaced. The existing pairing has no calendar expiry. This is for a new pairing only. No other queue needs activation.

```sql
update network_pilot.device set fingerprint='<confirmed fingerprint>',
  expires='infinity'::timestamptz,enabled=true
where name='jordan' and not enabled and fingerprint is null
returning name,enabled,expires;
```

To revoke access immediately run the following.

```sql
update network_pilot.device set enabled=false, fingerprint=null, expires=null where name='jordan';
```

Review the results privately.

```sql
select e.event, t.personal, t.context, t.attempts, t.result, t.finished
from network_pilot.trials t join hydra_ai_pilot.plan_events e using(key)
order by e.ends,t.personal;
```

A lease lasts 12 minutes. Three generation attempts per claim and three claims maximum. A fresh Qwen call evaluates groundedness, benefit, audience and unsupported claims. It is the same model and can make correlated mistakes. A null result after three claims needs inspection. The model receives a programme and optionally two categories and a speaker index. Require a practical benefit, question grounded in the programme, correct speaker and no invented facts. Review all 16 manually. Never promote synthetic advice to real members. Future public activation needs its own decision, member consent tests, expiry housekeeping and a separate member worker. No automatic publication.

## Jordan on Windows

From the extracted folder use the supplied Claude instructions. Run device.py pair locally first. Only after approval, check device.py status, run device.py trial interactively and then use Schedule.ps1. It checks pairing and registers a limited task at 23:00 local time. The PC must be awake with Jordan signed in and Ollama running. Keep the installation path stable. Task Scheduler will skip overlapping runs. Logs in %LOCALAPPDATA%\HydraStack\NetworkingTrial\latest.log are overwritten on each run. The worker stops when idle, after 100 claims or after an hour between jobs. Use Schedule.ps1 -Remove to unregister. Stop the schedule when the pilot ends.
