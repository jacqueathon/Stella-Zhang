# V11 private publication

Shaun · xzacutionar/v11-publication · base 107f5bf

Supabase migration 20261227231145 is already installed on HydraStack. Do not replay it there. PR #172 is the separately gated browser reader. This migration creates no workers, schedules, benchmark readers or publication jobs.

## Operating model

- Keep z11_private outside the exposed API schemas. Four private tables have RLS with no client policies by design. Only the two authenticated RPC wrappers are public. Each uses the signed-in identity. No service key belongs in a client.
- Enrolment and serving are separate switches. Both default to false on installation. Both were active at the 1 January 2027 integration check. The web reader stays off independently. A later consent UI must explain what is used and where processing occurs. Only after explicit opt-in call z11_reading_consent(p_enabled => true). An existing résumé upload does not opt anyone in. Passing false withdraws consent and cascades deletion of this user's V11 drafts and approvals. Workspace deletion does the same.
- The future trusted producer must obtain consent_id, description_sha256, source_token and valid_until from z11_private.inputs(owner_uuid, listing_uuid) before generation. Skip empty results. Use that exact revision and the latest matching evidence pack. Never update a token on an old draft. This release does not send any data to a PC.
- Stage a new z11_private.readings row with that consent_id, listing_id, source_token, context, question, optional fit and strategy, and a short expires_at within seven days. Never import benchmark cases as user readings. Do not include raw CVs, identifiers or sensitive details in the prose.
- An authorised reviewer checks the exact draft and sources for relevance, privacy and factual support before calling z11_private.approve(candidate_uuid, reviewer_name) via owner SQL. A false result means no new approval. No client can approve. Update revoked_at on the corresponding approval to withdraw it. Do not delete the latest decision as that could expose an older reading.
- z11_reviewed_reading(p_listing_id text,p_description_sha256 text) returns the reviewed object or null. It requires a current active posting, unchanged input token and a company pack captured within the past 168 hours. Only approved results use the frontend cache. The five-minute in-memory cache in #172 can delay revocation. HTTP responses request private, no-store.
- Expiry hides records. It does not purge them. Before enrolment agree a retention period, build the authorised writer and review process, and verify the consent flow and account isolation through the signed-in website. No retention schedule was added.

## Verification and rollback

Run python ops/z11/test.py to print the transactional SQL integration test. Execute the entire generated script together in an isolated Supabase test database. It substitutes fictional tables and identities, performs role checks and rolls back all test DDL. The test requires PostgreSQL with Supabase auth helpers and roles.

For the web preview, roll back by leaving the browser switch off. Changing shared z11_private.settings would affect existing readers. Only change those settings under a separately approved server release. Do not replay either installed migration.
