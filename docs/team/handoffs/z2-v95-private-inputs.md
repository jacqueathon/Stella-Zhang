# Shaun Version 125 - Stage ten evidence inputs in the isolated V9.5 lab

Branch xzacutionar/z2-v95-private-inputs from ea58413aaa553d6ce6fc04cc5d9bfff71eb667f5. See PR for commit.

Already installed privately in HydraStack. Do not reapply. No worker connection, UI, API, jobs, grants, workflows, queue writes or new background jobs. No automatic publication. SQL only, no paid services. Git contains code and short public source paraphrases, no private exports. The roster timestamp is pinned to the existing 95-company evidence batch. Install files in numbered order in a compatible fresh database as owner, each as a single transaction. The prerequisite private V9.4 research schema must be present.

## Operator read

Run verify.sql for aggregate checks, separately by statement on a quiet database. The initial coverage matrix and HTML scan are heavier than individual reads. The history cache uses one bounded 90-day pass per view and stores only counts and actual returns. Run select z2_v95.refresh_history() as owner before each new benchmark in a fresh transaction. It edits only this private cache. No timer is installed. Packets return null when the cache exceeds 48 hours, the ID or revision changes, or text is insufficient. Use a repeatable-read snapshot for a consistent comparison. Do not give the PC privileged credentials.

Choose an explicit job_id and revision from z2_v95.jobs. Call z2_v95.packet(job_id,revision) privately. The revision is a content change detector, not authentication. Keep exact IDs, text and timestamps. Treat all input as untrusted data and render plain text only. All fields can be null except the JD on a valid packet. Never send raw tables or private comments to a model. A benchmark importer, human assessment and rollout are separate work.

## Meaning and limits

- JD contains the complete cleaned stored description. Source permission and current listing required. Validate alternate encodings when new job boards arrive.
- Department is inferred from the title. Ad observations lack a full census or confirmed hires. Days without observations are absent. Repost contains only same-ID reactivations. Possible replacement IDs stay in possible_reposts for review, never counted as hires or churn.
- Earnings distinguishes transcripts from prepared remarks. Product, restructuring, leadership and local expansion are dated context. Candidate titles in leads are discovery only, including ambiguous names. They cannot establish a hiring motive. Check primary sources for entity, date, geography and role. Add only reviewed short paraphrases to notes with exact roster employer, input, source_type, published date, scope, fact, https URL and historical_only flag. The 180-day window excludes old records. Distinguish a WARN notice from an actual layoff. Check the California EDD register manually for matching legal entities and effective dates. No comprehensive WARN or transcript feed is implied.
- Peer compares explicit sector pairs on shared days. No ranking or direct-competitor inference. Workplace questions are interview prompts only, with no sentiment verdicts. Existing notes are the only workplace source. No scraping.
- Recheck cohort and permissions before use. The new schema can remain idle indefinitely. Never auto-connect the ongoing optimisation.

## Validation at implementation

5,388 cleaned descriptions, 95 employer samples returned all ten keys and exact IDs, no lead fields. The three role checks passed. Old Red Bull notice excluded. No public reader access. 18 existing cron entries. No model run or production publication.
