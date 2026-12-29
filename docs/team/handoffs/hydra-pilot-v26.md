# Hydra Intel V2.6 job detail pilot

Shaun (xzacutionar), Version 157, `xzacutionar/hydra-pilot-v26`, based on `77954c469dc394432fe5bedc0beee3127b3b90eb` after #203. The pull request records the checkpoint hash.

## What appears

The collapsed Hydra Intel panel sits in Company hiring outlook in Explore Jobs and My Matches, in Standard and Hissy. It shows an employer's dated listing count, up to three groups inferred from job titles, unclassified listings, selected updates with source links, a caveat and an interview question. Where the review supports two explanations, the panel displays both as possibilities. The panel gives no score or recommendation. Existing job analysis and forecasts stay separate.

The ten pilot identities are in `ops/hydra-evidence/release26.sql`. The current My Matches board configuration covers DoorDash, Figma, Reddit and Rocket Lab. The other six can appear in Explore Jobs when listings are available. The pilot does not add jobs to either feed, request personal data or affect ranking. Archived jobs and the signed-out demo do not use the reader.

## Access and release

Migration `20261229045326_hydra_intel_pilot_v26.sql` is installed in the main Supabase project. Do not reapply it there. It depends on V2.5. No editions were released as part of the migration. Merging the UI alone will leave the panel hidden until activation.

The no-argument RPC `public.hydra_pilot_briefs_v26()` returns a set of JSON objects. A signed-in, non-anonymous account can request all released briefs. This is an employer pilot with no cohort restriction. Direct access to private tables, editorial notes, drafts and the review inbox stays closed. Database checks bind a release to the company, review revision, selected URLs, caveat, question and exact review timestamp. V2.5 also validates identity, evidence and the current snapshots. Updates to advert counts alone can flow through if the title groups reconcile.

1. After approval, the database operator should check the exact review batch and sources against the approved copy. Confirm ten current reviews, 19 selected facts and five pairs for the initial edition. If a review is stale or the content changed, investigate it with the [V2.5 guide](hydra-editorial-v25.md) before release.
2. In a private copy of `ops/hydra-evidence/release26.sql`, replace `APPROVED_CHECKED_AT` with the exact verified batch timestamp including its time zone. The script deliberately has no default approval and will not overwrite existing releases. Do not commit a filled copy.
3. Start a transaction, run the script and use the check below. The synthetic identity is transaction-local and never creates an account. Roll back on a discrepancy. Commit only the approved result. The first rehearsal used rollback.

```sql
select set_config('request.jwt.claims',
  jsonb_build_object('sub',gen_random_uuid(),'role','authenticated','is_anonymous',false)::text,true);
set local role authenticated;
select count(*) as employers, sum(jsonb_array_length(b->'facts')) as facts,
       count(b->>'hypothesis') as hypotheses, count(b->>'alternative') as alternatives
from public.hydra_pilot_briefs_v26() b;
reset role;
```

4. Confirm with a real signed-in account on the deployed build. Open a pilot job, expand the brief, switch both themes and test My Matches when the same employer appears. Confirm that source links match the selected updates. Sign out, confirm the panel clears and verify an unrelated posting has no panel.

To suspend access, a database operator can revoke execution of the public RPC from authenticated. For a single employer remove only its row from `hydra_intel.pilot_release_v26` after verifying the employer and edition. A changed review needs a new explicit release. Never schedule the release script. Reverting the UI does not revoke the RPC.

The first open pilot job requests the batch once per signed-in session cache. Both themes share the in-flight request. After two minutes the mounted copy expires and offers an on-demand refresh. The listing snapshot has a hard 36-hour limit. There is no polling or browser storage. Sign-out aborts and clears the reader. Revocation stops new reads and previously viewed information can remain in an open tab until cache expiry.

## Checks

- Ran `node --test tests/*.test.mjs` in an isolated checkout containing 14 relevant test files. All 97 passed. The complete repository suite was not run.
- Ran the three migrations against a disposable PostgreSQL fixture with PGlite 0.6.4. Use the command below from the repository root with that package available in a separate test environment. It is not a production dependency. Covered 96 drafts, zero automatic releases, role checks, 30 suppression cases, four malformed nested values and refreshed listing counts.
- Replayed the reviewed batch offline and tested the installed function in rolled-back Supabase transactions. The selected fields matched all ten employers. Anonymous sign-ins received zero rows. An incorrect timestamp or nine eligible employers aborted the initial release. The committed release table was empty after testing.
- Chromium with local assets and fixture RPCs passed 20 scenarios, including both job views in both themes at 320, 390 and 1280 pixels. Additional checks covered all ten identities, jobs missing IDs, duplicate rows, delayed account switches, stale snapshots, expiry, withdrawal and refreshing an open brief. The separate private preview used the projected rows from the rollback test.
- No changes to collectors, GitHub Actions, model processing, matching, networking, profile data, billing or platform configuration.

```sh
node tests/hydra-pilot/check26.mjs \
  supabase/migrations/20261229041258_hydra_intel_evidence_v24.sql \
  supabase/migrations/20261229042931_hydra_intel_editorial_v25.sql \
  supabase/migrations/20261229045326_hydra_intel_pilot_v26.sql
```
