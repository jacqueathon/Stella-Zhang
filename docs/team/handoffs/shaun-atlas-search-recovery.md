# Atlas search recovery
Shaun Version 22 on shaun/atlas-search-recovery from 1ec401c. Commit ID in PR.

Supabase migration and function already deployed. The provider rejected the previous token (HTTP 422 SUBSCRIPTION_TOKEN_INVALID). A dedicated Web Search credential was installed in the existing Supabase secret with owner approval. Billing unchanged. No credentials in Git. Keep handler-side Auth verification and the service-only quota RPC. The prior handoff's attempt-based user deduction is superseded.

The shared 900 ceiling counts each reserved outbound attempt, even on failures. Five personal credits per UTC month are charged only when a non-empty set of supported profile links is prepared by the server. A pending lease blocks concurrent searches for 30 seconds and expires without personal charge. A browser disconnect after settlement cannot be distinguished from a delivered result. No profile payload, credential or query in logs. Use Supabase function logs filtered by atlas-search for stage, status and allowlisted error labels.

Live verification: failed searches preserved personal balance. Both prior deductions on the affected account restored separately before retest. A signed-in Zoox operations search returned five public profile links and a 5 to 4 transition. Two listed other employers. Review current affiliations and vacancy ownership manually. No messages sent.

30 targeted tests passed with node --test tests/*.test.mjs. supabase/tests/atlas-people-quota.sql passed in a rolled-back transaction. Merge to refresh the UI copy. Disable via ATLAS_BRAVE_FREE_ONLY if necessary. Do not roll back to the old charging RPC.
