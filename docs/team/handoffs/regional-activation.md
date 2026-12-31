# Regional job activation

Shaun Version 184, 30 December 2026 Pacific. Branch `xzacutionar/collector-resilience-coverage` on top of `d756d9a8a9518d007c578b2d243c006092162b01`. PR #235 records the resulting checkpoint. This supersedes the preview-only rollout notes for the 286 boards in Version 183.

## Search and AI

The public board reader checks location, posting ID, host, visibility and board completeness. It drops expired supplied deadlines. SmartRecruiters requires a live full detail response matching the company, title and location on the card. Neros uses the matching Greenhouse posting path. All 90 initial redirects were checked against the employer's corresponding job IDs. Employer websites are omitted where only a board URL is known.

The operator approved registration of the 286 boards including the original 14. `regional_intake.boards` holds their company IDs. They stay outside `collector_sources` so the existing regional and remote collectors do not inherit extra work. The service-only invoker function `publish_regional_jobs` checks board ownership and source URLs, then writes active jobs and attribution together. It rejects unknown boards, conflicting owners and overlaps with enabled verified sources. The existing job trigger records revisions. Plain descriptions are searchable through the signed-in Explore Jobs feed as soon as the transaction commits. Worker claims, analysis release, match scoring, account data and networking queues are untouched. Re-observing the same text leaves its revision intact. An eligible revision may wait for a local worker.

## Operations

- The initial production setup uses the regional employer intake migration and the output of `node ops/board-expansion/enrol.cjs` once, reviewed by a database operator. Registration is idempotent. The initial load uses the same preparation and RPC in batches of at most 100 verified postings. No posting payloads belong in Git.
- The independent main-only daily refresh runs at 18:31 UTC with its own concurrency group. It uses the existing collector environment only for the database step. Board reads and offline tests receive no credentials. The manual run writes to production. The preview is still public-read-only.
- Set `HS_REGIONAL_PAUSED=true` to skip future refreshes. To isolate one feed, a database operator can set its private board's `enabled` flag to false. This prevents further saves. Neither operation removes existing jobs or cancels AI work. Failed or absent observations never auto-close jobs. Review stale last-seen timestamps against the employer before any removal.
- Check the first scheduled run for provider throttling and partial coverage. The independent daily database growth check can flag this one-time import above 25 MiB. Keep the check active. Inspect measured size and other growth separately.

## Verification

The following passed locally, including 543 app tests, 95 Node collector and regional tests, and 113 Python tests. PGlite tests against representative tables separately covered 20 migration checks and repeat imports of 4,213 non-SmartRecruiters postings. The first live batch confirmed 100 matched source records, searchable descriptions and worker-eligible revisions. An authenticated-role search and detail lookup returned the Space Kinetic listing before analysis.

```sh
npm test
node --test collectors/hydrastack/*.test.cjs collectors/remote/*.test.mjs collectors/guard/*.test.mjs ops/board-expansion/*.test.cjs
for d in ops/research collectors/hydrastack/recovery ops/hydra-intel ops/hydra-financial ops/atlas12 collectors/network-plan collectors/network-ranking
do
  python3 -m unittest discover -s "$d"
done
(cd collectors/hydrastack/history && python3 -m unittest test_daily_history test_professional)
(cd ops/board-expansion && python3 -m unittest test_render)
actionlint .github/workflows/board-expansion-preview.yml .github/workflows/regional-employers.yml
```
