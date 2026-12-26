# Shaun Version 111 - Additional historical evidence

Branch xzacutionar/historical-market-evidence from bdb2f20. Commit SHA in PR.
Supabase migration 20261226220054 is already applied. Do not replay. The first import saved 303 analytics observations and 75 additional archive IDs. 65 missing priority employer-quarters have leads across 21 employers. Verified coverage remains 104 out of 560.
Read only in the signed-in operator forecast console under Historical collection. Reverting the UI has no effect on the existing datasets. Leave the private facts intact.

## Evidence boundaries

The 2023 [Luke Barousse dataset](https://huggingface.co/datasets/lukebarousse/data_jobs/tree/ed776e5a0a8c40ea9d5efbd800772ae52e140f3e) is labelled Apache 2.0. The alternate representation is the Hugging Face default train Parquet export. It has a reported posting date but no stable posting identity. Normalised employer, local city, day and title form a surrogate key. Multiple openings can collapse and advertisements repeated on other dates can remain. Treat these as observations.

[Arsh Koneru's LinkedIn Job Postings](https://www.kaggle.com/datasets/arshkon/linkedin-job-postings/versions/13) is labelled CC BY-SA 4.0. This second pass broadens the existing professional sample. Use the original listed timestamp in UTC, require a matching numeric job ID and LinkedIn URL and exclude same-source IDs already in the vault. The panel also hides subsequent same-source matches. Reposts and cross-source duplication remain possible. A source ID alone does not establish a verified employer publication.

The private import selects local records, drops descriptions and titles, and groups observations by employer-quarter. Review rights before publishing data or training models. Do not add counts together. A lead means the priority research panel has no observed advert in that employer-quarter. Confirm the original job, date, location, identity and duplicates independently before any promotion. No automated promotion or scoring changes. No new scheduler.

## Reproduction

Use a private temporary directory. Export the following single JSON result as names.json with operator access.

    select jsonb_build_object('targets',jsonb_object_agg(employer,aliases)) from hs_supplement.registry;

Use Python 3.11+ and PyArrow for Parquet, or the pinned CSV. Provide complete files only. Never commit source downloads, intermediate JSON or credentials.

    python collectors/hydrastack/history/alternative.py lukebarousse/data_jobs data_jobs.csv names.json > analytics.json
    python collectors/hydrastack/history/alternative.py arshkon/linkedin-job-postings postings.zip names.json > archive.json

Use the version 13 single-file postings.csv ZIP. Review the independent hashes and matched names before importing. The database checks the supplied digest against an allowlist. Only the operator sees the original bytes and must verify them. In a transaction bind the prepared JSON as a parameter to select hs_supplement.ingest($1::jsonb). Run twice, confirm zero additional inserts, inspect hs_supplement.cells, then roll back the rehearsal. Commit only the reviewed batches. Recheck counts and the original archive. New file versions require explicit review. The snapshot is static and future employers require re-running against a refreshed registry.

## Tests

Run python -m unittest test_alternative from collectors/hydrastack/history and node --test tests/supplement.test.mjs from the repository root. Run tests/supplement-checks.sql as an operator in a transaction. The fixture rolls back. Review the restricted operator view after merge.
