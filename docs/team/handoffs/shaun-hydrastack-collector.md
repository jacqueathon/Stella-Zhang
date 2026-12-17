# Employer discovery and collection

Shaun (@xzacutionar) · xzacutionar/hydrastack-collector · based on main 7ba6b5f.
Checkpoint “Shaun Version 7 - Add HydraStack collectors and discovery checkpoint”. See the pull request for the resulting commit and integration status.

The collector lives in collectors/hydrastack with its own installation instructions and lockfiles. The submitted checkpoint script was empty. The replacement previews by default and verifies explicit uploads against discovery_checks. The database schema and permissions must already exist. Credentials, input data and scan outputs remain local.

From collectors/hydrastack, both npm ci commands in the README passed, as did node --check on each JavaScript and CommonJS file and node --test checkpoint.test.cjs. Offline validation read eight local reports containing 1,647 observations. Upload tests used a simulated database. No live write, new scan, site change or scheduler was needed.

Next, review candidate ownership, consolidate repeated observations for analysis and test new providers before activation. No merge conflicts identified.
