# Dashboard refresh feedback

Shaun Version 87 on xzacutionar/worker-terminal supersedes the terminal layout in Version 86. The PR records the checkpoint SHA. The original /operations/ layout and the access rules in the AI operations handoff remain unchanged.

A refresh compares rendered values in memory. Only new rows, changed numbers and moving bars animate. Initial loads, filter changes and reduced-motion sessions skip the effects. No new requests, event storage, worker calls or schedule changes.

Run node --test tests/operations.test.mjs and node --check dist/operations/monitor.mjs. In Chromium, replayed two recorded responses, verified a stationary identical refresh, unchanged Jordan panel, all queue filters and the mobile reduced-motion setting. No operational data is committed.
