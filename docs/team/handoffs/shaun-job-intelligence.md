# Collected job details and revision history

Shaun (@xzacutionar), shaun/job-intelligence from main 5215c14. See the PR for the Version 10 checkpoint SHA and review status.

## Rollout

The production database already has the job_intelligence migration and the initial backfill. For other environments install the Explore jobs schema, apply the migration and run supabase/backfill-job-versions.sql repeatedly as the database owner until it returns 0. History starts at capture time. Earlier snapshot hashes cannot restore earlier text. The private career_feed.job_versions table retains raw and cleaned copies on non-empty description, title or location changes, including for later-inactive jobs. Keep career_feed out of exposed schemas. Atlas can query the table from trusted SQL using job_id and revision. Monitor storage and trigger latency. No new user access to the history or processing queue.

The account reads the current description on demand only for signed-in users with an active listing. Pay and sponsorship mentions are source lines, not conclusions. Skills are keyword mentions and exact profile overlap, not rankings. A short description may be incomplete. The new Lever adapter fills in lists and closing text on the next successful collection of each enabled board. Run the reviewed collector code on the scheduled machine. Updating the site alone won't update a local copy.

## Verification

Run npm test at the root (106 passed). In collectors/hydrastack run node --test checkpoint.test.cjs intelligence.test.cjs (4 passed). Chromium verified the expandable description, desktop and phone widths, four-hour timer, search, clear and return to Live matches with a real listing fixture and simulated session. Supabase checks covered 1,968 revisions, authenticated detail read, restricted queue access and transactional rollback tests for repeat and changed observations, claim and completion. Model responses were simulated. Test a real model on the collector host before increasing the batch. No conflicts with main. Roll back the UI by reverting the PR. Disable the model by removing HYDRA_AI_MODEL. Preserve history if disabling the trigger.
