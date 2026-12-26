# Jobs snapshot B

Shaun Version 105 on xzacutionar/z83-source-lines. See PR for the checkpoint. Migration 20261226194347 is installed. Do not reapply it.

The original shortlist had 265 jobs with one or more partial source lines after excluding pay and skills. The read-only audit recreates that cohort from the current source views. Counts can change as listings expire or new candidates arrive.

Codex reviewed 204 whole lines for 185 listings, including 62 higher priority jobs. Seven selections include an expanded source line, 28 others retain one or more intact original excerpts, and 150 use a different duty from the same listing. The latter are substitute selections, not completions of the original wording. Exclude ambiguous sections, unsupported field changes, repeated text, weak boilerplate and fragments. All 80 remaining jobs stay private. Individual selections, fingerprints and job keys stay out of Git.

A private owner-only table keeps reviewed lines separate from original drafts and recovery work. The inspector binds each replacement to the original candidate hash, revision and description hash. An invalid binding fails closed. Existing publication checks on evidence, review fields, employer, live status and fingerprint still apply. No edits to the worker, matching, networking, automation or original records.

The jobs-only snapshot jobs-20261226-b includes the original 40 plus 185 reviewed jobs. Use the owner switch with jobs-20261226-a as the expected previous snapshot. The prior pin fails closed when B is active. To revert, revalidate A, use activate_jobs with A as target and B as expected live, and restore the A frontend pin. For emergency withdrawal use switch_batch(null).

Validation includes node --test tests/atlas-release.test.mjs, source binding audit, comparison of the original 40 fingerprints, cohort membership, and staged cardinality. A synthetic signed-in database test does not exercise a real customer browser.
