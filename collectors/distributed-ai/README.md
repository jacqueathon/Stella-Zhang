# HydraStack distributed public-data AI pilot (Version 67)

The existing website, matching code and scheduled collectors are untouched. This is a separate, disabled-by-default experimental processing queue. The Supabase migration was applied and the rollback-only database smoke test passed on 24 December 2026. No workers, jobs or synthetic accounts remain. Do not re-run queue.sql against that database; it is the source record of the migration.

## Responsibilities and four phases

1. **Independent worker:** Zal's PC prefers corporate articles; Jordan's prefers university career events. Both run the same Python worker but choose their own installed models. No direct connections between PCs; no public Ollama port.
2. **Queue:** dedicated private schema, authenticated RPC, per-node allowlist, 200 primary jobs/day and 2,500 primary-job retention cap (up to 5,000 including verification). No service-role key or private customer data. Producer submits only approved public source records. No automatic retention cleanup yet; stop and review when cap reached.
3. **Allocation and recovery:** preferred worker gets its job first. A compatible other worker can take it after 10 minutes, or immediately after a declared failure and its retry delay. A 5-minute lease prevents double acceptance; expired lease can be reclaimed; three attempts then dead-letter. Completion checks owner and unique token. If other node is offline, verification waits for it.
4. **Validation:** local and server validation enforce bounded JSON, allowlisted tags and exact source quotes. Independent worker with a different model tag reanalyses without seeing the first result. Matching nonempty label sets = needs_review; different sets = disagreement; empty = insufficient_evidence. All are drafts, not proof. Model tags are not proof of distinct weights; compare digests and architectures before launch. Synthetic benchmark measures time and expected-label hits, not customer accuracy.

## Setup tomorrow (Windows PowerShell)

- Install Python 3.10+ and Ollama from their official sites. Confirm GPU and VRAM with Jordan; install current trusted drivers. Keep Ollama listening on localhost only.
- Run `ollama list`. Pull model sizes that fit VRAM, choose two distinct model tags/digests. Do not change existing Zal model configuration without asking.
- In this folder run `python -m unittest -v` and `python pilot.py benchmark --model EXACT_TAG --model SECOND_EXACT_TAG --reps 3`. Capture GPU, RAM, model tag/digest, median latency and label hits. These are synthetic fixtures; do not enqueue them in live pilot.
- **Before enabling:** database owner creates three dedicated, confirmed Supabase Auth accounts (zal, jordan, producer), not personal or regular user accounts. Review existing authenticated access surface; ensure these accounts have no user workspace or elevated role. Never share the Supabase secret/service-role key, database connection, GitHub token or personal passwords. Each worker gets its own password, publishable key only, no shared credential. Supply the publishable key as environment variable HYDRA_SUPABASE_KEY or prompt. Confirm no other account has pilot registry access.
- Database owner registers the exact UUIDs via SQL editor, substituting reviewed UUIDs (do not commit these):
  ```sql
  insert into hydra_ai_pilot.nodes(owner_id,name,kinds,producer,enabled) values
    ('<ZAL-AUTH-UUID>','zal',array['article','event'],false,true),
    ('<JORDAN-AUTH-UUID>','jordan',array['event','article'],false,true),
    ('<PRODUCER-AUTH-UUID>','producer',array[]::text[],true,true);
  update hydra_ai_pilot.control set enabled=true where singleton;
  ```
  Use least capability: if a PC cannot handle both categories, restrict its kinds array. This disables its fallback for the other category. The owner should enable only after testing account permissions and model availability.
- Each worker: `python pilot.py status`, then `python pilot.py work --primary-model EXACT_TAG --verify-model SECOND_EXACT_TAG --once`; after single-job test remove --once. Password prompt is intentionally interactive; no Windows scheduled task or stored credentials until security review.
- Producer only: download the latest existing #97 event workflow's public JSONL artifact, inspect for public data/consent and permitted source use, then `python pilot.py enqueue --file events.jsonl --events-artifact --confirm-public`. The script checks artifact hash, shape, host and absence of email. Hash is integrity only, not proof the event is real. Prefer original official source and verify fact/date.
- For corporate articles, use manually curated short public excerpts from the approved corporate domains. No direct access to the existing private article archive; no changes to #93 automation. Generic JSONL rows have shape `{"kind":"article","input":{"source_id":"stable-id","source_url":"https://approved-host/path","title":"Public title","source_excerpt":"Public excerpt","source_date":"2026-12-24"}}`. Check rights, no sensitive info, no user data. The full archive stays private. Automated producer bridging from #97 and #93 is not yet enabled; the existing collectors run independently.
- Producer polls `python pilot.py status`, and `python pilot.py review ID`. Review evidence in official source, tag semantics, date and disagreements before considering future product integration. There is deliberately no publish endpoint.
- Pause instantly using owner SQL: `update hydra_ai_pilot.control set enabled=false where singleton;` It stops new claims and enqueue; already leased jobs can report completion. Disable individual nodes or stop local workers if necessary. Never drop application tables or reset user data.

## Test status

12 Python unit tests passed (mock inference, no actual GPUs); database smoke test passed with synthetic users/rows inside rollback (access control, pause, deduplication, preference, wrong worker, same-model rejection, validation, fallback, stale lease, retry cap). Post-test database confirmed paused, zero jobs/nodes and zero synthetic accounts; anonymous RPC/direct authenticated table read denied. No GitHub workflows, Brian code, frontend or existing tables changed. Real GPU benchmark, HTTP authenticated round trip, test with both PCs and production source rights review are outstanding. Use source public-data scope only; no résumés, dossiers, questionnaires, account sync or matching output.
