# Local hiring waves

The sidebar estimates whether a company will advertise roles broadly across the tracked OC and LA market. It does not estimate net hires, applicant success, departures or the cause of a vacancy. The list of current openings still uses the selected function. Graduation in June suggests a July target unless a saved start month takes precedence. The planner subtracts three calendar months from a user target. It never infers July from a quarterly estimate.

The working definition local-wave-v1 requires at least 10 first-observed ad IDs, at least 125% of the median quarterly number in the four immediately preceding quarters and at least two IDs in each of three different title-based functions. This is an initial product definition, not an empirically calibrated threshold. A large one-team campaign or lone replacement fails the test. Different IDs may represent reposts. Functions are approximate and are not official departments. Audit source changes, title coverage and board scope before interpreting results.

## Private evaluation

Use the private quarter_evidence view installed separately (see PR 73). Do not replay existing migrations. From an authorised database session export the following as a JSON array outside Git.

    select company_id,source_type,quarter,covered,new_titles from atlas_metrics.quarter_evidence;

From this folder with Node 22+, Python 3.10+ and scikit-learn:

    node wave-panel.mjs /private/quarters.json > /private/wave-input.json
    python waves.py /private/wave-input.json 2027 > /private/wave-results.json
    python test_waves.py

The model uses rolling origins. At each origin only labels from already closed quarters can enter training. A quarterly outcome needs four prior quarters and a fully observed target. Missing, incomplete or unclassified quarters are withheld. The model uses employer volume, breadth, seasonal comparisons and forecast horizon. It needs examples of both outcomes. The Brier baseline is training prevalence. Multiple forecasts for an outcome are dependent. No private score automatically becomes a public rating.

## Display contract

dist/company-waves.json starts empty. A future review can add a lower-case employer key mapped to quarter numbers 1–4, each containing target local-wave-v1, matching numeric year and quarter, probability in [0,1] and explicit boolean reviewed and calibrated flags. Require independent out-of-time calibration, comparison against seasonal and prevalence baselines, enough evidence for the horizon and a human check before release. Earlier first-ad probabilities, archive appearances and surviving publication dates cannot be relabelled. No eligible forecasts at launch.
