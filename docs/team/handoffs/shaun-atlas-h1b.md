# Shaun Version 35 - Show regional H-1B history on Atlas job cards

Branch shaun/atlas-h1b-history based on a6e92dbb13f64b4329a2489e1c584c5a77118145. Checkpoint SHA in PR.
Signed-in dashboard cards, Live matches, Explore jobs and Archive use an expandable employer summary. One lazy four-hour cache per dashboard, reset at sign-out. Ranking, job text and people credits are independent. Public demo has no access.

supabase/migrations/20261219204816_atlas_h1b_summary.sql applied in production. The no-argument authenticated RPC returns only annual counts for reviewed name pairs. Extend the explicit pairs after checking new names. They are name matches, not identity guarantees. Regional petitioner records may be partial and are not vacancy eligibility. Never add new-employment counts to totals. No name match and unavailable are separate states.

Verified 60 annual rows, 29 employer names, 3600 of 5136 active listings. Anonymous execution and authenticated raw view reads denied. Node syntax checks and node --test tests/{h1b,job-feed,job-detail,career-research,job-network}.test.mjs passed (28). Local Chromium tested Explore jobs with real summary data at 360 and 1080 pixels, keyboard disclosure, shared request and independent job details. After merge confirm the live dashboard with a signed-in account. Revert frontend before dropping the RPC if needed. No history edits.
