# Jordan's assignment | 24 December 2026

- ID: NET-20261224-01
- Window: 24 December 2026 00:00 through 25 December 2026 11:59, Jordan's local time. Otherwise HOLD.
- Action: READINESS
- Code: df19987ae50afda261421c23b4ce26c7cd0c1096 (PR #108, includes #107)
- Goal: establish the original offline 16-case baseline before any further prompt changes.

First check whether the V2.0 readiness run at this commit is already in progress or has been attempted. If so, use that report or wait for it. Do not launch a duplicate. The earlier V73 two-draft smoke report alone is not this benchmark.

Follow JORDAN_INSTRUCTIONS.md. Show Jordan the command and wait for approval. From a clean, verified checkout of the code commit above, with local Ollama and qwen2.5:14b already available, run once:

```powershell
.\collectors\network-worker\Readiness.ps1
```

Expect 8 network-plan, 8 network-lab and 12 network-worker tests. Both smoke drafts must pass before the local benchmark starts. The script exits non-zero if any benchmark case fails. Preserve partial results. Do not rerun to replace failures.

Report both smoke drafts and check for invented people, whether the note addresses the member and whether the question connects their skill to the target session. Count passed cases out of 8 shared, 8 personal and 16 total using the case suffixes. Include withheld, rejected, errors, missing cases, attempts and reasons. Distinguish model pass rates from human review. The script prints case outcomes, not every benchmark draft or per-case timing. Do not infer unseen details.

Stop after reporting locally, regardless of outcome. No scheduling, pairing or uploads.
