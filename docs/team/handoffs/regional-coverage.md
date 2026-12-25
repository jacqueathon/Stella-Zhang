# Shaun Version 81 | Regional coverage audit

Branch xzacutionar/coverage-audit from b5cd556 after PR #115. Checkpoint SHA in PR. Migration already installed on HydraStack. Do not replay.

The regional collector only calls saveJobs with selected listings. Eight successful feeds therefore appeared as missing. On 24 December Pacific, direct public API checks returned 205 listings, none matching the current city list. Seven non-empty sources and one explicitly empty Tenant Inc. board have real diagnostic observations. These are not collector runs. Remote and multi-location eligibility rules are unchanged.

On the next scheduled save after merge, Greenhouse, Lever and Ashby report clean zero selections with a single bounded RPC after the existing employer loop. Empty results are not closures. No inserts into jobs, companies, runs, job versions or AI queues for these checks. SmartRecruiters and Workday use different selection logic and are excluded. Credentials are unchanged. A telemetry failure remains visible through expiring coverage and cannot fail the existing collection. Preview and all-region runs do not record zero selections. The independent guard still rotates public checks when successful saves are absent.

Check after the next scheduled run. Diagnostic observations expire from the healthy count after nine hours, just like saves. Historical observations remain stored.

    select employer_name,outcome,last_save,last_zero,listed,origin from hs_guard.coverage where outcome <> 'saved' order by 1;
    select checked,summary->'coverage',summary->'coverage_gaps' from hs_guard.health order by checked desc limit 3;

Ordinary accounts have no access to the audit RPC. If a gap returns, check the collector status, board payload and regional filters before changing the registry. The separate global heartbeat continues to use real successful saves. To roll back, revert the collector change and retain the audit rows. No deletion required.

Validation in collectors/hydrastack with locked dependencies and mocked public board and Supabase endpoints: node --test coverage.test.cjs checkpoint.test.cjs extended.test.cjs save.test.cjs (12 passed). Live SQL checks included rollback-only service role acceptance, wrong-token rejection, anon and authenticated denial, and an owner-run health sweep. No production collector dispatch, Workday request or worker changes.
