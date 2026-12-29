# Research automation, phases 1–3

Shaun, branch `xzacutionar/research-automation`, based on main 0ef2a1e. See the pull request for the checkpoint SHA.

## Rollout

1. Review and apply migration 20261229113000 before processing 2027 records. The two existing archive writers retain their lower and future-date bounds. The coverage view now follows the current quarter. The legacy internship repository key is deliberately stable across upstream renames. Frozen forecast studies and older benchmark windows remain fixed.
2. The professional manifest adds four 28 December snapshots from a pinned revision. The existing professional workflow takes up to two per run. Use preview before saving. Keep existing pause controls and storage budgets. An exhausted manifest is explicitly logged. Workday cooldowns now show warnings and are never overridden.
3. Run HydraStack public research review on main, or wait for Tuesday 16:31 UTC. Check the five individual job summaries and JSON artifacts. These are public-source metadata only, retained 30 days and replaced by a new set each run. This workflow has no database credentials. Configure SEC_CONTACT to a monitored address. On access limits stop and wait for provider recovery. Set HS_RESEARCH_PAUSED=true to pause new collection.
4. Scheduled collector freshness checks elapsed time since a completed scheduled success every six hours. It warns on a more recent failure and fails on stale or missing history, including intentionally paused or newly installed workflows. Manual previews do not count. See ops/research/health.py for thresholds. A green workflow cannot establish data freshness on its own. Inspect source warnings and record counts. Set HS_FRESHNESS_PAUSED=true to pause the monitor.

## Review and promotion

The catalogue lists possible US job datasets by metadata. Verify terms, region, dates, provenance and schema before adding any feed. The inventory records all eligible files of the existing open-apply dataset and compares paths with the manifest. Unlisted files include other providers and dates outside the sampling cadence. Each week the latest Ashby, Greenhouse, Lever and SmartRecruiters snapshots supply dated OC/LA board leads, regional advert counts and role counts. A board can overlap another provider or an existing employer. Verify the employer and current official board before onboarding. For historical promotion pin the revision in professional.py, add one reviewed path per provider and observation date to professional_sources.csv, test and preview. No automatic enrolment.

California Competes provides commitments and recaptures. SEC Form D uses the latest available quarterly archive, preserves amendments by accession and keeps sold and offered separate. Never sum amendments. FDA 510(k) covers substantially equivalent decisions in the current and preceding calendar year for CA applicants. These feeds use regional or normalised watchlist matches. Verify employer identity, location, source and date. None proves recruitment. Do not feed unverified records into matching, forecasting or LLM queues. Retain first-seen times separately when comparing repeated snapshots.

## Verification and rollback

Run actionlint on both new workflows, python3 -m unittest discover -s ops/research, python3 -m unittest test_daily_history test_professional in collectors/hydrastack/history and node --test workday-daily.test.cjs in collectors/hydrastack with v52 dependencies installed. For preview, run python3 ops/research/collect.py with catalogue, archives, california, sec or fda in a fresh directory per run. Install duckdb 1.4.4 for archives. Review generated JSON outside Git. Disable new workflows or revert code if necessary. Preserve existing records and avoid reinstating old date caps over newer observations.
