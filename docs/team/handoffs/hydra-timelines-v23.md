# Hydra Intel V2.3 private timelines

Shaun (xzacutionar), Versions 150 and 153, xzacutionar/hydra-timelines-v23. Main c3eeb7bdb03b44ceda009ae7821e4b04f3187125 includes #196, #197, #199 and #200. The PR records the checkpoint hash and status.

## Editorial scope

Assemble one private briefing per employer from V2.1 screened facts, title-based advert counts and V2.2 dated financial records. Source dates and quarter ends have separate labels. A year-on-year comparison requires matching fiscal periods, validated sources and a latest quarter within 200 days. Show calculated values explicitly. Withhold percentages for unsuitable bases. Preserve adverse developments, including the distinction between a planned and completed reduction. Exclude unverified news, duplicate tracking links and unsupported explanations. Keep the original ten pilot employers first. Hypotheses require a dated source fingerprint within 180 days, a compatible department, an alternative explanation and no flagged item. No ratings, models, user data or UI edits.

The preview used 96 stored employer records with 91 distinct events and 119 quarterly entries. Nineteen briefs include a possible explanation. Headlines and raw review leads are excluded. Review dates and linked sources before any publication. Verify that the team and product match before reusing an explanation.

## Validation and deployment

Run python3 -m unittest discover -v under ops/hydra-timelines. Fifteen tests passed. Checked all 96 reader selections at phone and desktop widths. Replayed the private migration twice with a 96-employer fixture in local PostgreSQL (PGlite), rejected a missing employer and checked client execution restrictions. The local replay used fresh test timestamps.

Supabase recorded migration 20261229035205_hydra_timeline_v23.sql on 29 December 2026 UTC. Do not reapply it to that project. For a new database V2.1 and V2.2 are dependencies. A production dry run was rolled back, followed by one atomic refresh of 96 private drafts. All 96 matched the submitted records and all 210 timeline entries were present. Verified application client restrictions and removed the temporary import table. After review, merge through the normal PR process and enable HYDRA_TIMELINES_ENABLED=true. Dispatch a preview first, then verify a save and the scheduled 09:49 UTC job. The job requires fresh upstream inputs within 36 hours, uses the existing hydrastack-collector environment on public main and publishes no artefacts. HYDRA_INTEL_PAUSED=true also suspends refreshes. The PR job only tests fixtures without credentials.

On an authorised machine with database environment variables, python3 -I worker.py --reader /private/new-timelines.html writes a private local preview. The --save flag replaces the database snapshot atomically. Never commit the output, input rows or credentials.
