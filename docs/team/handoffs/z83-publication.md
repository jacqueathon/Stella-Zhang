# Z2.0ai recovery review and disabled publication

Shaun Version 99 · xzacutionar/z83-publication · base a87143a · checkpoint recorded in the PR

## 26 December 2026, Pacific time

The audit ran against the current Supabase source views. It covers all 1,414 recovery candidates, including 334 from the 344 higher-risk tasks. The other ten higher-risk tasks were already in manual or source review. This is automated evidence screening. It cannot establish semantic completeness, article truth or permission to republish. No record has editorial approval from this audit.

| Category | Checked | Exact source available and matched | Provisionally clear | Hold |
|---|---:|---:|---:|---:|
| Jobs | 1,137 | 1,137 | 506 | 631 |
| Headlines | 277 | 275 | 0 | 277 |
| Total | 1,414 | 1,412 | 506 | 908 |

The 506 include 161 higher-risk jobs. All 3,393 job excerpts were compared with the live descriptions. Exact copying can still yield a heading or an incomplete sentence. Treat short text, boilerplate and eligibility language conservatively. Flag counts overlap. See results.json for counts by reason and repeatability checks. A repeat headline is a subsequent occurrence of a normalised title or URL within one employer. Cross-employer duplicates are not merged.

All 277 headline URLs were Google News intermediary links with metadata-only source policy. Two current source lookups failed. Verify original publisher, company, date, link and permitted use independently before reconsideration. The reader excludes Google News links. A direct URL alone is insufficient for editorial approval. No article bodies are included.

The 5,935 original draft results and 1,414 recovery candidate payloads had identical before and after fingerprints. There were 88 manual review, 10 source review and 1,044 pending tasks outside this snapshot. Recovery candidates supersede their originals. Never add these counts to the original draft total to estimate unique output.

## Operational boundaries

Supabase migration 20261226184404 is already installed. The SQL copy under ops/z83 is for review and reproducibility. Do not reapply it to the same project. No changes to application code, workers, schedules, matching or networking. No new grants on source tables. The public reader requires an authenticated non-anonymous account and an exact active batch, kind and key. The frontend release ID remains null. The service role and web roles have no direct staging or switch rights.

## Before any release

1. Resume the existing recovery worker separately. Repeat audit.sql after the queue drains and check changes against this snapshot. Reassess all other original drafts independently. A pending or held recovery row blocks fallback to the original.
2. Review the source and complete field sets as owner, including pay units, sponsorship and export restrictions. Use z83_private.inspect_one(q,id) to get the current fingerprint and allowlisted payload for each eligible selection. No row means hold. The payload status is the client wire format and does not confer approval. The audit SQL can also be run privately with the final aggregate replaced by a select of q, id and flags from flagged. Never post source text or fingerprints for individual rows to GitHub.
3. Assemble an explicit reviewer-approved private JSON array of q, id, fingerprint and approved=true. Use a new batch ID and call z83_private.stage(batch,reviewer,manifest) as owner. Duplicates and mismatches abort the entire transaction. Only reviewed fields and approved headlines may be included. Maximum 20 headlines per exact employer. Keep the manifest and approval trail private. Profile the complete batch in isolation before cutover. Owner-side bulk rechecks can take longer than an interactive SQL timeout.
4. With synthetic fixtures in isolation, verify both active surfaces, session change, source revision, loss of approval, account isolation, and rollback. The production dry run only covers disabled behaviour. Confirm final audit and obtain release authorisation. Pin releaseId only in a separately authorised cutover. The owner function z83_private.switch_batch(batch) requires no pending work and rechecks each fingerprint. Until then leave both gates off.
5. To withdraw a batch the owner can call z83_private.switch_batch(NULL) and restore the null frontend ID. Withdraw the entire batch for a revoked item and create a fresh reviewed manifest. New reads must return null. Refresh existing sessions to clear already displayed excerpts.

## Validation

Ran ops/z83/audit.sql and dry-run.sql checks against Supabase. The dry run rolled back a private test selection, rejected changed, duplicate and unapproved records, and left zero batches. A separate inspection of all 1,414 candidates returned the same 506 eligible records. None of the 98 manual or source review tasks were eligible. Critical issues check returned none. No production active test performed.
