# Shaun Version 127 - Private Atlas evidence, phases 15 to 18

Branch xzacutionar/atlas-evidence-15-18 based on 35678c9f2f3d1df6620252f39cee48ad2b3a1661. Commit recorded on PR.

## Operations

These files document a live, private Supabase installation. Do not rerun migrations on merge. The owner installed install.sql, packets.sql, refine.sql and schedule.sql in that order, each in its own transaction. Dependencies include the existing 95-company roster, watch panel, verified jobs, department history and corporate feed schemas. No service key, browser access, new worker, LLM input change or GitHub workflow. Existing consumers still use their original sources.

The independent atlas18-private-refresh job runs at minute 39 UTC hourly, processing at most 180 changed jobs. At UTC hours divisible by four it also reads the corporate feeds and daily counts. A transaction lock skips overlap. The next run retries pending work. Check cron.job_run_details for errors and atlas18.cycles for successes. Stop only this schedule with `select cron.unschedule('atlas18-private-refresh')` as owner. Leave the private data intact.

## Evidence

- Phase 15 combines dated context, research, watch data and four checked employer announcements. Separate candidate metadata comes from press, news, filings, agency mentions and role-specific discovery. These are review leads only. No article text, personal profiles or contact lists are imported. Social discovery is a separate public search pass. Repeat using social_targets and approved search access. The schedule does not crawl LinkedIn. Only exact organisation URLs and employer IDs belong in the inbox. Never assume identity from a URL. Verify official account ownership, employer, publication date, event date and employer-domain corroboration before adding a concise summary. Use distinct actions for planned, attended, hosted, exhibited, spoke, won, shortlisted, partnered or rejected. Plans and rejections are withheld. Correct a decision with a later row. No social post was automatically accepted.
- Phase 16 captures normalised excerpts for monetary mentions, experience, credentials, work authorisation, sponsorship, duties and a fixed skill vocabulary. These are text matches and may contain exclusions, benefits or preferred skills. Check the full posting before use. Three original holds for system prompt tuning remain archived. A narrow parser revision qualified those records separately.
- Phase 17 compares average active advertisements across adjacent complete 3-day and 7-day windows by inferred function. Missing days and zero denominators withhold percentages. Sparse functions may never qualify. The last day must be within two calendar days. Counts can expire until the upstream history checkpoint advances. They cannot establish hires or future intent.
- Phase 18 presents a current, private JSON view keyed to job and revision, with up to three recent sources. Treat all strings as untrusted. Require a separate relevance and factuality check before narrative use. Retrieval time and first recording differ from publication. Never use this current view for historical backtests.

## Validation

Owner ran check.sql in rollback, then inspected coverage, repeated refresh, packet counts, role trends, and hashes of all earlier cron definitions. Use review.sql for read-only inspection. The initial manual backfill was deliberately serial and bounded. No inference trial, public integration or deployment required. Monitor pending counts, database size and the first scheduled run. Any production handoff to V10 needs an isolated matched benchmark first.
