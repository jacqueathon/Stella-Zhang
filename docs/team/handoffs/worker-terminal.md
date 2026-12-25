# Worker terminal

Shaun Version 86, xzacutionar/worker-terminal from 963bf47 after integrating the company dropdown. See the PR for the checkpoint SHA. Follow the AI operations handoff for access and data definitions.

The /operations/ view uses the same authenticated RPC, display-only controls and 60-second foreground refresh. Two hourly charts scale independently. The activity feed combines the latest Zal assignments with only the latest aggregate Jordan draft and report timestamps. An active assignment can have no reported model. No new worker calls, permissions, schedules or database changes.

Node syntax and tests/operations.test.mjs passed. Synthetic timestamps cover Jordan’s report and draft transition. The real worker had no submitted trials at verification. Snapshot layouts and all three queue filters were tested at 1280 and 390 pixels. Recheck the production layout after merge.
