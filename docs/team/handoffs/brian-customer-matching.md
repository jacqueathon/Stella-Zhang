# Customer matching handoff

Contributor: Brian Uong. Task branch: `brian/customer-matching`. Base: `77b6d443b435f611d22e362687fce89c030952c4`.

Customer onboarding now saves career focus, comma-separated skills, optional preferred location and optional graduation month in the account-owned workspace. The dashboard maps these fields to the existing job ranking. Existing accounts retain an unpersonalized research order until they add a focus and skills. The job cards already display overlap reasons and dated snapshots, and their details link to the research source.

Validation: `npm test` (73/73); `node tests/account/synthetic-browser.mjs` (mocked A/B accounts at 1440 x 900 and 390 x 844, cross-context reload and isolation); `git diff --check` (clean). The existing full Python browser fixture and PostgreSQL RLS script were updated but could not be executed locally because Python and a running PostgreSQL instance were unavailable. The synthetic browser script uses an injected mock account service, not live Supabase.

**Rollout gate:** Apply `supabase/migrations/202612020001_workspace_matching.sql` to a team-authorized staging database after the earlier migrations and before deploying this account UI. Independently verify two synthetic users' sign-up confirmation, reads/writes, refresh, sign-out, cross-device reload and RLS with the real Supabase SDK and the existing `tests/account/browser.py` and `tests/account/rls.sql`. Do not merge or promote the new UI against a database lacking the four new columns: account reads will fail. Production migration and rollout need separate review.
