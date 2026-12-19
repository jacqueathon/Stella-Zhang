# Shaun Version 39 - Isolate daily Workday employer failures

Branch shaun/workday-isolation from bddfa265e5192ca8595fe2142ad89042006020bb. Checkpoint hash in the pull request.

This supersedes the stop-on-first-error behaviour in the original daily Workday handoff. Each employer keeps its own queue and cooldown. HTTP 429 and 503 remain warnings. Other errors set a failing exit code after the remaining boards have had their turn. If a database write fails, the failed board's new cooldown may be missing. Check the run log and workday_daily_state before manually retrying.

From collectors/hydrastack, ran `node --test workday-daily.test.cjs regional.test.cjs extended.test.cjs`. All 30 passed, including six simulated cases for Ingram after Edwards. No live requests or database changes. No changes to scheduling, four-hour collection or publication.

After merge, check both employer lines in the next daily run and compare attempts and staged records in Supabase. A successful run can still report zero jobs.
