# AI operations

Shaun Version 85, xzacutionar/internal-worker-monitor from e078cb1. The PR records the exact checkpoint.

Open /operations/ on the signed-in production origin. The HTML shell contains no operational data. The Supabase RPC checks auth.uid() against hs_ops_monitor.readers on every request. This is a dedicated access list, independent of editor privileges. Production has one authorised owner. Leave new environments empty until an administrator verifies the intended account. No service credential belongs in the browser.

The migration has already been applied in production. The dashboard refreshes once a minute while visible and clears its content on sign out, hidden tabs and failed requests. It never calls a worker function or attempts recovery. A lease is an assignment, not evidence that a particular model is generating tokens. Model names come from saved results. The view measures queues, not unique vacancies or GPU utilisation. A second worker joining those queues would contribute to the same totals.

Zal covers Atlas queues 7 and 8. Current drafts count as processed, not validated or published. Stale rows are shown outside the denominator, including overlapping superseded references. Review / delay includes held items, delayed retries and expired leases. The chart counts current draft records in rolling one-hour windows by update time. It is not a permanent event log.

Jordan covers general and personalised trials, opt-in requests and aggregate report counts. Member preferences, event choices, account IDs, messages and credentials are never returned. Queue eligibility uses event dates, consent version, gate status, expiration and retry limits. Completed records that expire can fall out of totals. Pairing does not establish that Jordan's PC is online.

Run node --test tests/operations.test.mjs and node --check dist/operations/monitor.mjs. Verify a denied session, owner refresh, filters and logout after merge. To revoke dashboard access remove only the relevant reader grant in hs_ops_monitor.readers. No collector, GPU or matching changes are required.
