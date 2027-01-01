# V11 job reading preview

Shaun · xzacutionar/v11-job-readings · base 107f5bf

The switch in dist/job-reading.mjs is off. Keep it off pending separate release approval. The account and Jobs routes do not mount the beta, check enrolment or request V11 readings while disabled. The server settings are independent and may be active for other readers. Do not change them for this integration. No database, worker, collector or scheduling changes are included.

## Read contract for the next integration

The personal reader supports z11_reviewed_reading with p_listing_id (text) and p_description_sha256 (lowercase hex SHA-256 of the exact UTF-8 description). The subsequent opt-in role beta uses z11_role_beta instead. The integration limits requests to catalogue listings with an exact ID, a current description and no held fields. A published job overview always takes priority. The personal RPC returns null or one JSON object.

- version 11, status approved, owner_id and listing_id strings and description_sha256
- reviewed_at and expires_at in UTC ISO format
- context and question as plain text. The question is for the hiring manager and ends in a question mark.
- Optional fit and strategy as plain text. Each paragraph is limited to 2,200 characters and the question to 400.

The server must derive the owner from authentication, enforce account isolation and consent, and check the current profile, job revision, evidence freshness, expiry and approval before returning a reading. Use only the approved publication store. Never expose the private benchmark tables or queue generation from the read path. Disable shared HTTP caching. Test cross-account denial and revocation before enabling.

The browser keeps up to 32 readings for up to five minutes per dashboard mount or until server expiry, whichever comes first. Revocation can take that long to reach an open session. Remount on profile changes. Closing and reopening a job retries a failed lookup. While waiting, on errors or after expiry, retain the existing briefing. No local model connection is needed. The website still needs network access to load jobs.

## Release checks

Run node --test tests/job-{reading,detail,feed,path,intelligence}.test.mjs. In a signed-in preview verify desktop and mobile, account switching, changed descriptions, missing data, revoked approval, timeouts, warm cache and a disconnected worker. Check Apply now, forecasts and contacts. Confirm the disabled build makes zero reading calls. Roll back by disabling v11Enabled and rebuilding.
