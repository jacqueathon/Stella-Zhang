# Networking V5 morning readiness | 1 January 2027

**Ready for Jordan's supervised synthetic pilot. Disabled.** No live inference, production queue transactions, migrations, task registration or deployment. The PR records the exact checkpoint. [Setup and copy-ready prompt](../../docs/team/handoffs/JORDAN_V5_VERIFICATION_SETUP.md).

## Evidence from the isolated Windows worktree

| Check | Outcome |
| --- | --- |
| `py -3 -B ops/network50/test_worker.py` | 13 passed including gate refusal, model metadata, mocked outputs, priority yield, lost acknowledgment, retry, pause, stop and HTML escaping |
| Rules benchmark in the same command | 20,000/20,000 expected classifications across ten repeated fixtures in 0.043 seconds on one run. CPU rules only |
| `py -3 -B ops/network50/test_queue.py <PostgreSQL-bin-folder>` | Passed with test-only psycopg 3 binary package and a fresh password-protected loopback cluster, stopped after testing |
| SQL assertions | Disabled, expired and wrong credentials denied. Direct table access denied. Priority, deduplication, rights/date filtering, stale lease, replay, retry limit and aggregate metrics passed. Python step completed a mocked job through the actual SQL function |
| Setup and controls | Temporary Windows profile path, dummy publishable configuration, DPAPI round trip, Pause, Resume and Stop succeeded. Unauthorized Start refused. No real account paired |
| Readiness | This PC reported the model installed, Ollama occupied, primary idle unconfirmed and GPU telemetry unavailable. No generation request made |
| Isolation | Separate worktree and branch from main 90e1497. Only V5 package and handoff paths changed. V4.2 schema simulated in disposable fixtures |

Windows PowerShell's default script policy blocked local files here. Local scripts were tested with process-scoped RemoteSigned and in PowerShell 7. No persistent policy changes. Use an approved shell on Jordan's machine.

## Outstanding before ongoing activation

1. Jordan verifies actual task coverage, idle GPU, installed local model and response quality. Measure timing and check Networking performance during the pilot. Cancellation is cooperative.
2. The authorized owner provisions an isolated Supabase project, confirms the device fingerprint and approves a short synthetic run. Hosted HTTPS/RPC behavior remains unverified.
3. Jordan confirms the dashboard, queue totals, recovery and controls on his PC. Keep stopped pending his explicit authorization.
4. Review final V4.2 fields and rights with its owner before any import. There is no automatic publishing or cross-version write-back.
