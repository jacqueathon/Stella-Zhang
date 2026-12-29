# Hydra Intel V3.0 job detail pilot

Shaun (xzacutionar), Version 158, branch `xzacutionar/hydra-pilot-v26`. PR #204 records the checkpoint hash. The branch started at `77954c469dc394432fe5bedc0beee3127b3b90eb` after #203. This release supersedes the V2.6 interface in Version 157. Leave the V2.6 release table empty.

## Student experience

Open a pilot listing in Explore Jobs or My Matches and expand Hydra Intel near Company hiring outlook. Standard and Hissy share the same signed-in reader. In Hissy, each employer has a Wall Street analyst, a Private Eye, an industry icon and a work illustration. The chart, hiring and question sections have their own icons. Art is local and static. Source links open in a separate tab.

The approved set covers Action Property Management, Anduril Industries, DoorDash, Figma, Hadrian, Reddit, Rocket Lab, Scale AI, SpaceX and True Anomaly. The existing My Matches board list includes DoorDash, Figma, Reddit and Rocket Lab. A brief appears only on a live job for the exact employer when the edition is available. The panel does not change which jobs appear, their scores or forecasts. Archived jobs and the signed-out demo do not use the reader.

The analysis and two possible explanations stay tied to the approved date. The listing count and groups based on job titles can refresh independently. Five briefs have revenue figures with links for six quarters. The other five use sourced company developments. No suitability rating or application recommendation is generated.

## Operator release

The main Supabase project already has the V2.6 migration and `20261229072315_hydra_intel_edition_v30.sql`. Each installs an empty gate. Replaying migrations alone never publishes content. Do not run the V2.6 release script for this UI.

1. Confirm owner approval of the exact V3 edition. Check its named companies, citations, quarterly links, analysis dates, hiring counts and groups against the private source. Confirm all ten V2.5 reviews are current and all 19 selected URLs are represented.
2. For the initial release use a private copy of `ops/hydra-evidence/release30.sql`. Supply the verified review timestamp and reviewed JSON array. Use the literal placeholders once, with a safe dollar-quote delimiter absent from the input. Keep data out of version control. Never schedule this step or replace the timestamp with the latest review automatically.
3. Rehearse inside a transaction. Compare the entire response to the approved copy under the authenticated role, including the independent opening counts and groups. The first edition has 10 employers, 29 updates, 20 hypotheses and 30 revenue bars. Check anonymous sign-ins receive no rows and anon lacks execution. Roll back the rehearsal. Apply with the same assertions in one transaction only after checks pass. Repeated or partial inserts fail.

```sql
select set_config('request.jwt.claims',
  jsonb_build_object('sub',gen_random_uuid(),'role','authenticated','is_anonymous',false)::text,true);
set local role authenticated;
select count(*) as employers, sum(jsonb_array_length(b#>'{edition,facts}')) as updates,
       sum(jsonb_array_length(b#>'{edition,hypotheses}')) as hypotheses,
       sum(jsonb_array_length(b#>'{edition,chart,bars}')) as bars
from public.hydra_pilot_briefs_v30() b;
reset role;
```

4. Check the production alias and client version. In a signed-in session open an eligible listing, check the source links in both themes, try My Matches when available, then sign out and check that the panel clears.

## Access and withdrawal

The no-argument RPC `public.hydra_pilot_briefs_v30()` is for non-anonymous signed-in accounts. There is no cohort restriction. The private table enforces the exact edition fields. Drafts, unpublished leads, review notes and raw timelines stay private. Each edition is bound to the employer, revision, selected URLs, context, question and review timestamp. A changed review or stale snapshot hides the affected brief. Updated analysis requires a new explicit editorial release.

To suspend new reads, revoke execute on `public.hydra_pilot_briefs_v30()` from authenticated. To withdraw one edition, verify and remove only its matching private row from `hydra_intel.edition_v30`. Rolling back the UI alone leaves the reader enabled. A tab may show cached data for up to two minutes. The hard age limit for listing data is 36 hours. Opening a pilot job starts one shared on-demand request. There is no polling, browser storage, profile upload or model call. Sign-out clears the reader.

## Checks

- `node --test tests/*.test.mjs` passed 101 tests in a focused 15-file checkout. The full repository suite was outside this checkout.
- Replay with @electric-sql/pglite 0.6.4 in a disposable test environment. Both tests use synthetic data. V3 covers grants, suppression, nested fields, rollback and refreshed counts.
- Local Chromium checks used job components, the account reader and fixture responses. They covered both themes, both job views, six viewport widths, all eligible employers, source links, missing and stale data, expiry, logout and account switches. The Supabase rehearsal used transaction-local identities.
- No changes to scheduled jobs, data collectors, LLM processing, ranking, networking, résumé features, billing or platform settings.

```sh
node tests/hydra-pilot/check26.mjs supabase/migrations/*_hydra_intel_evidence_v24.sql supabase/migrations/*_hydra_intel_editorial_v25.sql supabase/migrations/*_hydra_intel_pilot_v26.sql
node tests/hydra-pilot/check30.mjs supabase/migrations/*_hydra_intel_evidence_v24.sql supabase/migrations/*_hydra_intel_editorial_v25.sql supabase/migrations/*_hydra_intel_pilot_v26.sql supabase/migrations/*_hydra_intel_edition_v30.sql
```
