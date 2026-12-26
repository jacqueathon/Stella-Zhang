# Z2.0ai interim repairs

Shaun Version 101 · xzacutionar/z83-repair-review · main d92c780 · checkpoint in PR

Private one-time operations ran on 26 December 2026. Migration 20261226185225 and capture/propose have already run. Do not replay or schedule them. No worker, publication, job matching, networking or collector changes. Both gates remain off. The repair schema has RLS and no client access. No new records in the publication tables.

Capture pins the audited 1,414 candidate cohort and 908 holds. The 631 held jobs yielded 295 proposals preserving unaffected field groups and 122 alternate sections from employer text. Flagged fields were omitted in full. Exact source, complete field meaning and eligibility must still be reviewed before any replacement. Recheck returned 417 of 417 with 898 matching excerpts, 83 higher risk. Two candidates need particular attention for pre-employment screening language. The remaining 214 jobs have no suggestion.

The 277 headlines include 79 repeat employer/title rows linked to a lead record without deleting them. Eleven source leads were recorded privately by a manual publisher check, including two indexed pages with conflicting dates. Verify usage permission, original page dates, relevance to hiring and identity separately. Never silently replace a headline with a syndicated item. No news article bodies in the repair tables.

Use triage.sql for counts, then recheck.sql for the same automated screen on proposed job excerpts. Treat any missing, changed or flagged item as held. Compare current source and candidate hashes with held.source_hash and held.input_hash before review. Check exact employer, revision and field completeness manually. Proposals do not feed the release reader. Any future promotion needs separate approval, a fingerprint-bound adapter and the full post-recovery audit. Do not overwrite original tasks or bypass the existing gate.
