# Incremental jobs publication

The owner authorised the first 40 listings after testing. The reviewer was Codex. No human review of individual records is implied. The first batch is jobs-20261226-a. The migration under ops/z83 is already installed on the project. Do not apply it twice.

## Review

506 unique active listings matched current revisions and passed inspect_one. The additional checks excluded 35 with pay or skills, then 265 without exact whole lines, then 48 with no new excerpt, then 114 without a sufficiently clear association to the relevant section. Of the remaining 44, four were withheld for wording or classification. The 40 selections contain 120 excerpts, including 12 higher-risk listings. Keep individual manifests, job keys and fingerprints private. No headlines or repairs were released.

## Operation

Use a fresh jobs- batch for each explicitly reviewed cumulative snapshot. Include all still-approved listings to retain. Audit exact source, heading, context, active listing, employer, revision, duplicates, pending fields and permissions before creating the private manifest for z83_private.stage. Do not treat eligibility as approval. Reject stale or ambiguous entries. The existing general switch still requires full recovery.

Test the snapshot using z83_private.activate_jobs(target, expected_live) in a rollback transaction. Use null only when no batch is active. Confirm authenticated reads and guest rejection, changed fingerprints, hidden items and withdrawal. Pin the matching ID in dist/atlas-release.mjs through a reviewed deployment. Old clients fail closed after a switch. Activate as owner only after authorisation. To withdraw use z83_private.switch_batch(null) and revert the frontend pin. Refresh open sessions to clear rendered text.

## Verification

Ran node --test tests/atlas-release.test.mjs (9 passed). Tested the staged snapshot under the authenticated role in a rolled-back transaction with a synthetic identity. All 40 returned exactly one row. Verified wrong batch, missing job, company, anonymous identity, changed fingerprint, stale switch expectation and rollback. No changes to workers, recovery state or workflows.
