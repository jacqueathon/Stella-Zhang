# Shaun Version 130 - Atlas V1.2 fallback discovery

Branch xzacutionar/atlas-fallbacks-v12 based on 37dcba6ef55e0bf0863d4981a0fe7c63ef721bb9. Commit in PR.

## Isolation and operation

The owner installed ops/atlas12/install.sql once. Do not reapply. Run verify.sql read-only to inspect the private coverage and last runs. No existing schedules, ingestion tables or production views changed. V1.2 reads the V1.1 panel and historical review metadata and keeps new rows in atlas12. No publication, model requests or automatic approval. No new credentials. The existing collector environment is used only by a fixed-destination save step. Disable just this workflow or set ATLAS12_PAUSED to true. Retain the evidence tables.

After merge the workflow targets 11:52 UTC daily using standard public runners. Manual runs default to preview. Uses V1.1 Reader with per-host pacing, access controls, a 100-second start cutoff and up to 20 requests per host. No login or paid search. Only metadata from listed sites. Do not retry blocked sources via other clients. Shared feeds check the panel for explicit names. Short and ambiguous names need context. Company-specific routes include historical examples as well as reusable feeds. Static examples cannot discover future releases. ZipRecruiter uses the existing SEC filing stream through atlas18.review, with an older issuer archive as a secondary check.

## Reading the results

- Candidate scores are review priorities, not probabilities. SEC ranks 98, investor and RSS 95, issuer 85, partner 75, trade 70, shared 60, earlier unverified 50, event and parent 40, undated V1.1 links 25.
- Dates come from page labels and feed fields. Missing dates remain missing. Exclude future and pre-2022 results. Check both date and employer relationship before use. Never treat an event date as publication. News may not describe hiring.
- The review view groups identical normalised long titles on the same date per company. Short or undated entries use URL and day. Original variants remain available. Changed wording can produce separate groups. Existing context is counted separately. A candidate does not fill an evidence gap until reviewed.
- Inspect atlas12.runs.checks for no_match, restricted and failed sources. Check the Actions summary and the latest run ID. Writes stop at four per rolling day, a 4 MiB local table guard or a 440 MB database guard. No automated deletion.
- Run python -B -m unittest from ops/atlas12 with the pinned workflow dependencies. Eleven offline checks passed. Initial source pass, duplicate replay in rollback, access restrictions and coverage verified. Do not commit private.json.
