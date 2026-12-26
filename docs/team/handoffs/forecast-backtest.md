# Shaun Version 104 - Private posting wave backtest

xzacutionar/forecast-backtest · base eb47e4a · commit in PR

Migration 20261226192125 is already applied. Do not replay. Only forecast console readers may load the aggregate inputs. Open Historical collection → Compare hiring prediction models to compute in the browser. No new schedule, write path, stored score, training service or public release. Reverting the interface leaves history intact.

## Interpretation

The outcome is an increase of at least five observed ads AND at least 25% from the preceding quarter. It does not measure hires. Each example needs three consecutive observed quarters. Missing quarters are unknown. Source IDs and URLs approximate distinct postings, and changing coverage can create apparent waves. The as-recorded series freezes each ad quarter at its Pacific closing time using the first capture. The replay includes later recoveries. The latter is only a diagnostic.

At each origin fit on all earlier origins, including only labels closed by then. Require 20 examples across three earlier periods and three cases of each outcome. These are experimental minimums. Fit regularised logistic models with training-only standardisation, mean imputation and a three-measurement minimum per feature. Compare Brier loss on the same rows against the smoothed training rate and the history-only model. The latter covers log volume, clipped growth and quarter sine/cosine. Current estimates are restricted to timely observations and are withheld when the training gate fails.

The combined model adds comparable year-over-year changes in net obligations, revenue, R&D, payroll, hires and separations. Use original filing dates, matching concepts and recipient sets, and all 12 regional sectors. Allow a lag of one quarter for company measures, two for payroll and three for workforce flows, looking one additional quarter back for gaps. As recorded also requires actual observation by the origin before choosing revisions. Regional inputs require a majority of that employer's ads in one covered county using the same selected cities as the indicator study. Reviewed corporate event counts require approved timeline entries known by quarter end. No approved events were available at implementation. Review changes to mutable upstream approvals or coverage before prospective use.

## Verification

Run node --test tests/backtest.test.mjs tests/forecast-console.test.mjs tests/history-coverage.test.mjs tests/indicator-study.test.mjs and node --check dist/operations/forecasts/forecast.mjs. Verify both restricted panels after merge. Initial retrospective result across 77 tests and 37 employers was 0.2212 combined versus 0.2196 history only. No timely tests. Keep research separate from production scores. Preserve a future independent holdout before making any promotion decision.
