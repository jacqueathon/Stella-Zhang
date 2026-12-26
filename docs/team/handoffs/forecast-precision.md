# Shaun Version 93 - Display hiring-wave probabilities to two decimal places

Shaun · xzacutionar/forecast-precision · base ec6ec82 · exact checkpoint recorded in PR.

Only the internal forecast table changes presentation. Shared model estimates remain equal. The guide explains why. No changes to forecasting, historical evidence, automation or workers.

Run node --test tests/forecast-console.test.mjs. Check that repeated probabilities stay equal and missing data remains a dash. After merge check /operations/forecasts/ for two fractional digits.
