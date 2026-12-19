# Quarterly modelling | Private research

The website remains unrated. No task in this directory writes website probabilities. No user profiles are read. Treat any output containing tracked board information as private.

## Direct outcome

The estimand is at least one local ad ID first observed by a tracked employer board with a title assigned to a given function during a Pacific quarter. It excludes returning IDs, the initial inventory and withholds quarters containing unclassified new titles pending review. It cannot establish a hire or an individual's prospects. Source changes start separate histories. A scan gap can hide short-lived jobs even in a covered period.

The private quarter_evidence view is already installed. Its SQL is recorded for reproducibility. It derives counts on read from the existing scheduled scan pipeline. The quarter must be closed with a prior baseline, a closing scan within a day, no gap above 24 hours, and matching first-observed counts. These are operational thresholds. Independently confirm feed continuity and title quality. Do not fill absent quarters with zeros.

From an authorised database session, export the following as a private JSON array. Keep input and outputs outside Git.

    select company_id,employer,source_type,quarter,covered,new_titles from atlas_metrics.quarter_evidence;

From this directory with Node 22+, Python 3.10+, numpy and scikit-learn installed, replace /private with a private working folder.

    node direct.mjs /private/live.json > /private/board-panel.json
    python direct.py /private/board-panel.json 2027 > /private/direct-audit.json
    python test_quarterly.py

The rolling logistic model requires four consecutive covered quarters per series, a known subsequent outcome to train and both classes in pooled training. Each origin trains only on outcomes then available. It estimates horizons 1–4 at year-end. Series missing at a target are skipped. No 2027 direct predictions are possible from December 2026 tracking alone. Re-run for later target years as evidence builds. The private estimates require independent validation of calibration, coverage and classifier errors before any release.

## Separate historical experiment

Use pinned SimplifyJobs snapshots in snapshots.csv. Download each https://raw.githubusercontent.com/SimplifyJobs/REPOSITORY/COMMIT/.github/scripts/listings.json into /private/cache/COMMIT.json. employers.json is a JSON array of employer names in the feed at evaluation, not a feature used for fitting.

    node prepare.mjs /private/cache /private/employers.json > /private/panel.json
    python quarterly.py /private/panel.json /private

An observed positive is a unique dated advertisement for a matched function and employer found in one of two early-career snapshots for that quarter across 17 selected cities. No record means no archive match, not no recruiting. IDs, URLs and company/title/day keys are deduplicated chronologically. Title rules are shared with the website. Snapshot omissions, industry mix, name variants, overlap, seasonality and coverage changes can strongly bias results. Early-career records do not represent experienced roles.

Train using 2024–25 with repeated origins, then test from the 2025 year-end against Q1 to Q3 2026, scoring only previously seen employer/function pairs. Pool roles with regularised logistic regression. Features include recency, frequency, employer volume, matching season, horizon, quarter and function. Baseline is constant training prevalence. Brier is mean squared probability error. Lower is better. The 95% interval resamples employers 2,000 times, conditional on this fixed test period. It does not capture calendar drift. Current feed subset is retrospective. No 2026 Q4 test as the quarter is incomplete. The research CSV refits including the partial 19 December snapshot. Q4 2027 has no corresponding held-out quarter. Do not map these numbers to the public forecast field.
