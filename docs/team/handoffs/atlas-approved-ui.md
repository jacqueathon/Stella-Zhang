# Atlas approved excerpts and company headlines

Shaun (xzacutionar) • xzacutionar/atlas-review-ui • main 44715ef • Shaun Version 95 • commit recorded in PR

## Current state

The release ID in dist/atlas-release.mjs is null. Customer sessions make zero publication requests in this state. The existing description, profile matching, networking, company timeline and forecast continue to work independently. No migration or production publication is included.

## Contract for the final audit

After the audit, build one immutable batch of approved records, choosing a single version per listing or employer and source. Recheck current revisions and employer identity. Exclude unresolved candidates, stale sources, placeholders, duplicate headlines and conflicts with pending review fields. Never grant browser access to worker schemas. The signed-in reader must enforce the active batch and approval on the server, even when called outside the site.

The proposed authenticated Supabase RPC is atlas_published_v1(p_batch text, p_kind text, p_key text). Return null unless the requested batch is active. Return only allowlisted response fields. Resolve job keys against current listings and company keys against exact canonical dropdown names. Do not use fuzzy employer matching.

- Envelope fields are batch, status ("published"), kind ("job" or "company"), key and rows.
- Job rows require exactly one approved record with status "approved", description_sha256 (lowercase SHA-256 hex of the exact UTF-8 description returned by explore_job_detail), and evidence with one to eight field and quote pairs. Allowed fields are duty, qualification, skill, pay and sponsorship. Quotes are exact source substrings of 12 to 400 characters. Omit unsupported fields. A released field replaces its previous excerpts, so supply its complete reviewed set. Preserve eligibility and original descriptions.
- Company rows must contain status "approved", employer, title, observed (YYYY-MM-DD), published (YYYY-MM-DD or null) and a verified HTTPS publisher url. Return the newest 20 or fewer. The UI distinguishes discovery and publication dates and labels headline-only evidence.

## Cutover

Stage and verify the RPC with a test account in an isolated environment. Test account changes, missing RPC, slow responses, approval revocation, job revisions and source links. Recheck matching, networking, timeline navigation and quarterly forecasts. Pin releaseId to the approved batch on the release branch. Deploy after authorisation and activate the server batch atomically for both surfaces. Verify with a fresh signed-in browser. Deactivate the batch to stop subsequent reads and revert the ID to null to disable requests. Already rendered excerpts can remain until navigation or refresh.

Local validation uses node --test tests/*.test.mjs on the selected suites listed in the PR. Synthetic examples are confined to tests.
