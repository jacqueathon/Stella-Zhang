# Hydra Intel V3.0 employer rollout

Shaun (xzacutionar), Version 164. Branch `xzacutionar/hydra-intel-v30-rollout` starts at `8ccab520040434a9410fb534cf4435809e9865f4` after #209. The pull request records the checkpoint SHA.

## Where to find the briefs

Sign in and open **Jobs → Company insights**. **Browse employers** opens with the most complete available company brief expanded. The directory prioritises revenue quarters, then sourced updates, then hiring explanations. Tracked listings break ties, followed by company name. The remaining employers stay alphabetical. Choose another employer from the dropdown to switch briefs. Collapsing and reopening the directory keeps your selection if the employer is still listed. Leaving the tab and returning starts with the first employer again.

The directory also covers employers without a current advert. Expand **Hydra Intel** inside a live job in Explore Jobs or My Matches for the same brief when the employer name matches exactly. The existing match list, scores, filters and archives are unchanged.

Both themes use the same text and sources. The Hissy theme reuses local illustrations. The opening snapshot and the analysis each show their own date. Counts grouped by job title can change independently of the dated analysis and can differ from current filtered results.

At the 29 December 2026 release, ten pilot and 86 additional editions contained 170 dated updates, 15 six-quarter revenue charts and 74 pairs of possible hiring explanations. The remaining 22 explain the limits of the evidence. No candidate scores or application recommendations are generated.

## Release and checks

The primary Supabase project has migration `20261229084422_hydra_intel_rollout_v30.sql`. It creates an empty private table and a signed-in reader. The ten original editions retain their own approval checks and RPC. The additional 86 were released together using a private copy of `ops/hydra-evidence/rollout30.sql`. This is a one-time insert. Do not rerun it on a populated release or commit filled scripts, drafts, review leads or private exports.

For a clean environment, load the reviewed pilot first. Supply the additional reviewed JSON array in place of `APPROVED_JSON`, after checking both dollar delimiters are absent. Each entry binds employer, website, revision, hiring_at, openings, departments and edition. Rehearse within a transaction and roll back. Require the exact roster and compare every returned document with its reviewed input under the authenticated role. Test anonymous denial. Commit the same insert and assertions together only after verification. Replaying the migration alone never promotes drafts.

`public.hydra_intel_brief_v30(null)` returns names only. A single exact employer name requests one edition. The reader rechecks the snapshot, identity and evidence revision and reconciles job counts on each request. New chart values and sources must match the verified filing series. Stale or changed evidence suppresses the affected brief. Its directory entry may remain visible with an unavailable message. Recheck the upstream snapshot and review any changed evidence before a separate editorial update. Keep this step out of scheduled tasks.

The browser requests briefs only on demand. The in-memory cache lasts at most two minutes and sign-out clears it. No model, account profile, paid data service, background worker, new dependency or scheduled refresh is involved. The upstream freshness limit is 36 hours.

Run `node --test tests/*.test.mjs` and the existing pilot tests. With PGlite 0.6.4 available in an isolated environment, run `node tests/hydra-pilot/check96.mjs` followed by the paths to the evidence V2.4, editorial V2.5, pilot V2.6, edition V3.0 and rollout V3.0 migrations in that order, then the featured brief migration as the sixth path. The fixtures use only synthetic records.

## Withdrawal

To pause this reader, revoke execute on `public.hydra_intel_brief_v30(text)` from authenticated. The legacy pilot RPC is separate. To withdraw one additional employer, verify the exact ID and revision, then remove only that approved row from `hydra_intel.rollout_v30`. To restore the previous UI, revert this task's frontend changes. Neither action needs a collector or automation change.
