# Daily Atlas activity

After team review and merge, apply sql/daily_waves.sql once in the target Supabase project before enabling scheduled writes. The title RPC still returns observed and titles. The sidebar also works with the old response. No new client credentials.

Use the existing hydrastack-collector environment with SUPABASE_URL and SUPABASE_SECRET_KEY. On main, run Atlas daily hiring activity with save off for a preview, then with save on. Scheduled runs request a write at 14:23 UTC daily. Set repository variable HYDRA_WAVES_PAUSED=true to suspend. No model host is required. Check the workflow summary for counts and compare a job's sidebar with the current feed. If a newer scan has arrived the sidebar will show Live feed, even after a successful run.

The numerator counts active ads assigned to a function with at least two ads. The denominator includes every active local ad for that employer, including unmatched titles. Functions approximate departments. Even 100% can describe a single function. This statistic cannot establish a surge or hiring odds. If a daily snapshot is over 48 hours old, unavailable or inconsistent with the current board, calculate the same statistic from the live titles. If the feed itself is unavailable, omit the statistic.

The Python model re-evaluates the separate first-seen ID series. Eligibility, outcomes and aggregate Brier scores go to the workflow summary. No private estimates or job titles are saved to the activity table. Reviewed calibrated odds still require the separate release process. Historical and current employer lists can differ.

Run python -m unittest test_waves test_daily_waves with scikit-learn 1.8.0 and Node available. From the repository root run node --test tests/role-outlook.test.mjs tests/job-feed.test.mjs.

## 2027 quarter cards

Reviewed, calibrated company wave percentages take precedence. Then come reviewed local-model directions. The new daily fallback is an experimental recurrence rule. Two same-quarter results must be known from a single tracked board, including the four preceding quarters required for each wave comparison. Zero, one or two waves produce Low, Moderate or High respectively, always with low confidence. It is a planning heuristic, not a calibrated forecast. This newest cohort has insufficient direct history.

For incomplete coverage, show past aggregate ad counts separately. Only 2025 and 2026 quarters that have ended are considered. Use a single provider, preferring more matching seasons then recency. The five sampled professional categories have uneven coverage. A planning flag requires at least two categories in the earlier matching quarter and 10 ads with at least three categories having two or more ads each in the later quarter. The flag cannot establish an increase relative to baseline. Absence never implies low demand. Ignore stale summaries and omit new planning signals once the target quarter begins. The year is scoped to the existing 2027 planner.

The Supabase migration includes the seasonal column and reads the professional archive from PR 77. Use this PR's final SQL when installing. No raw model output, individual job metadata or private probability is added to the activity table.
