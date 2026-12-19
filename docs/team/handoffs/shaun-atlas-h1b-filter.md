# Shaun Version 36 - Filter Explore jobs by H-1B approval history

Branch shaun/atlas-h1b-filter based on a7d3f47a7dd2d35ea49ad34a313b6cfca0e4131c. Checkpoint SHA in PR.

Applied supabase/migrations/20261219210356_explore_h1b_jobs.sql in Supabase. Authenticated Explore jobs searches use explore_h1b_jobs for positive new employment or any approvals, before counting and pagination. Keep eligibility aligned with atlas_h1b_summary and the job badges. Default and Clear use the original explore_jobs. No matching or ranking changes. FY2024–26 OC/LA petitioner evidence is incomplete and cannot establish eligibility for a vacancy.

Validated node --check on both changed modules, node --test tests/{h1b,job-feed,job-detail,career-research,job-network}.test.mjs (28 passed), tests/explore-h1b.sql and authenticated searches including employer, keyword and place. Local Chromium with Supabase response samples passed at widths 360, 768 and 1280, including page two, remount, refresh and reset. After merge, verify the deployed authenticated dashboard. Revert the frontend first if rolling back. The separate RPC can remain unused.
