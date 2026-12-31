# Collector resilience and regional coverage

Shaun Version 182 on `xzacutionar/collector-resilience-coverage`. Based on `f248eea61e6bfb2d2d457ec0807fd86cd82fe8e4`. The pull request records the checkpoint hash. Prepared for teammate review on 30 December 2026 Pacific.

## What changes

- Regional and US remote public board GETs can retry short transport and server failures up to twice per employer and eight times per run. Board failures are isolated and the step summary separates partial coverage from a total failure. Failed saves and restricted responses are never retried by this change. No changes to Workday or the independent guard.
- The freshness monitor waits for the first eligible public indicators and research review slots on 2 and 5 January 2027 UTC. A missed first slot warns for 12 hours and then fails. A completed failed first run still fails immediately. Existing success thresholds stand.
- Hydra Intel limits short SEC retries. A denial, throttling or a long hold stops the run's remaining SEC reads. The summary can show dated quarterly revenue from the existing financial ledger and reviewed statements for affected issuers. This read-only fallback does not overwrite SEC data or clear the access failure. Long server holds must be respected across separate runners. Set SEC_CONTACT to a monitored organisational address and verify the next scheduled result. A no-reply address now prompts a warning. A contact change cannot guarantee access.
- Atlas checks seven additional feeds on two previously approved hosts. Overlapping mentions are deduplicated and an empty or blocked feed does not count as usable. The minimum remains 18 readable routes. Historical recovery bounds the GitHub revision query to the existing 31-day acceptance window and limits public download retries. Storage controls are unchanged.

## Jobs and isolation

The roster in `collectors/hydrastack/expansion-boards.json` is separate from the live registry. The 14 boards were absent from the registry by provider and token, employer and website at validation. Only a matching, separately enabled regional entry can use the new location and identity checks in a production import. Existing boards retain their selection rules. The new preview requires no database or model access.

Run from the repository root in an environment without Supabase credentials.

```sh
cd ops/board-expansion
node --test preview.test.cjs
node preview.cjs
python3 render.py
```

After merge the independent workflow checks public boards daily at 19:11 UTC or by manual dispatch on main. Pull requests run offline preview tests only. The searchable HTML artefact expires in three days. Partial results are labelled and the failed status is retained. Set HS_BOARD_PREVIEW_PAUSED to true to pause the preview. No existing workflow file or schedule changes.

There is no live enablement, database migration, deployment or user-data write in this change. New active job revisions become eligible for the running LLM worker. Keep live registration separate until the extra workload is authorised. Before activation review current source identities, overlaps, available capacity, worker backlog and the shared remote collector. If rolling back after merge, pause the preview and revert this change through review. Preserve existing data and worker state.

## Validation on the checkpoint files

Node 24 and Python 3.12 with the repository's locked collector dependencies, DuckDB 1.4.4 and the Atlas workflow dependencies. All 720 checks passed.

```sh
npm test
node --test collectors/hydrastack/*.test.cjs collectors/remote/*.test.mjs collectors/guard/*.test.mjs ops/board-expansion/*.test.cjs
for d in ops/research collectors/hydrastack/recovery ops/hydra-intel ops/hydra-financial ops/atlas12 collectors/network-plan collectors/network-ranking
do
  python -m unittest discover -s "$d"
done
(cd collectors/hydrastack/history && python -m unittest test_daily_history test_professional)
actionlint .github/workflows/board-expansion-preview.yml
```

- 543 app tests, 68 collector and preview tests, and 109 Python tests passed. Workflow lint passed separately.
- Public preview on 30 December Pacific read 1,262 postings. The 882 distinct regional links cover 78 Orange County and 804 Los Angeles County listings. Some listings share a title or cover multiple locations. Browser checks at 390 and 1,250 pixels exercised search, both filters, empty results, reset and link targets.
- Replaying those exact responses through collector-v5-local.cjs with simulated database writes matched all 882 URLs, 882 source records and 882 snapshots across 14 runs. The first replay exposed omitted Garden Grove and Malibu listings and a general interest form. The final shared selection rule fixed those for the new boards only. The test used a simulated database. It did not submit applications.
- A replay of 193 scheduled GitHub runs across 21 monitored workflows gave 18 notices including two awaiting their first slot, two warnings and one genuine SEC failure. Simulated SEC denials preserved the failure and exercised the fallback.
- Live Atlas preview read 38 of 40 routes with 158 candidate mentions. The seven new routes had no direct panel matches in this sample. The previously failing 15 February 2026 archive read returned revision 3e9d1301989f with 16,209 records. No ZipRecruiter entry qualified for that slot.
