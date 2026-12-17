# Explore jobs

Shaun (@xzacutionar) · shaun/explore-collected-jobs · main 22920e8
Checkpoint “Shaun Version 8 - Connect Explore jobs to Supabase”. See the PR for the SHA and review state.

Signed-in students can browse collected listings next to Brian's on-demand Live matches. Archive, matching, ranking, demo and the collector schedule remain separate. The new tab queries on entry, filter, page change, manual refresh and every four hours while visible. A hidden tab catches up when visible. Last seen is an observation, not a guarantee of availability. The Windows collector must still run to ingest changes. Only enabled sources receive periodic updates. Company marks reuse the site's favicon service with an initials fallback.

The SQL migration has been applied to the collector Supabase project. It requires the existing jobs and companies tables. For a separate staging project, provision the collector schema first, then apply the migration. Keep career_feed out of exposed API schemas. Only the authenticated role gets the read-only API projection. Never add a service key to the web client. For a code rollback revert the PR. Keep the RPC until old clients have drained.

Validation: npm test (104 passing), authenticated SQL pagination (1,968 unique IDs), location and employer filters, and anonymous execute privilege denied. After review, check the signed-in production tab against the latest collected time, including fallback marks. No conflicts with the base. No changes to the live matching algorithm.
