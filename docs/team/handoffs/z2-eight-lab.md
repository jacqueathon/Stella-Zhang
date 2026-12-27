# Shaun Version 121 - Isolated V9.3 evidence comparison

xzacutionar/z2-eight-lab from 797ea1dbf2b5f8d01455787df2f1ab4c7ccf6feb. Checkpoint in PR.
No install, scheduled task, sync, release or production integration. The older evidence renderer now rejects optional review-link files and writes empty review link maps for future snapshots. Existing records are untouched. This supersedes the earlier optional-links instructions.

## Operator

Use a separate clean checkout and private folder outside any repo or sync path. From ops/z9/eight run python -B -m unittest and python -I -B bench.py PATH_TO_PACKET. Default validates only. Use the private Z2-V93-Eight.json file or export the ordered packet objects from export.sql as one JSON array using existing authorised read-only access. Keep data and outputs off GitHub. JSON content is pinned. Contact details and web addresses are filtered in SQL, but treat source text as private.

Only when the local optimiser has finished and the GPU is reserved for this run, append --run-idle once. The flag is operator confirmation, not a lock. Uses existing local Ollama, three model tags and 16K context. Do not run concurrently with other GPU work. No self-start, uploader or publication. Each run writes a fresh Z2-Eight-* folder in the user's home. Treat partial score.json as incomplete until both arms finish.

## Design

Use the pinned Git V9.3 candidate validators, model roles, retry and rewrite path. Controlled baseline gives the writer a fixed title, location, listing count and available weekly samples. Expanded adds stored description, inferred functions, dated results, daily history, organisation, products, same-sector comparisons and exact historical workforce observations where available. Missing stays absent. Use the same full-context reviewer in both arms without the arm label. The original five titles are fixed to one stored posting each. Hadrian and Verkada separately exercise organisation and product evidence. This experiment has a new baseline, not a reproduction of earlier local scores. Report held cases in the denominator. Inspect both drafts manually against the frozen source before adoption. No statistical or automated publication decision.

## JobSpy

postings.py reads a permitted JobSpy CSV and writes a separate new private JSON file. This path excludes ratings, links, company descriptions and comments. Never treat ads as employee testimony. It cannot alter the pinned benchmark. Tested with the upstream JobPost serializer at speedyapply/JobSpy 7a0daee2a793b8b0bc587b8ebe199b0426b4ddca against seven stored job descriptions offline. No third-party crawling or new dependency.

Five experiment tests, seven renderer tests and 32 candidate tests passed. The latter require copying story/notes.json into a temporary copy of candidates/v9.3.0. Without the fixture two existing tests error. Live GPU run pending.
