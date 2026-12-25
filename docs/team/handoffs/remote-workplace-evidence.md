# Remote vacancy checks

Shaun Version 83 on xzacutionar/remote-workplace-evidence, base c009bf8. See the PR for the checkpoint SHA.

The first remote run saved 100 boards. MobilityWare supplied only a general interest form with a remote marker and an HTTP URL. A separate replay of the six public postings saved zero qualifying roles for that board. The original run remains red. General interest and future opportunity titles now skip before URL processing. Only an exact matching Greenhouse board and numeric job path can upgrade from HTTP.

Both migrations have been applied in production. The private conflict list keeps evidence in storage and excludes flagged versions from authenticated searches. A trigger on new remote versions checks descriptions once. The second migration marks historical general interest forms. The collector omits those titles going forward. The operations dashboard counts raw selections. Use the authenticated listing RPC for the distinct visible count. Multiple location postings for one role may have separate URLs.

Validation used node --test collectors/remote/*.test.mjs tests/job-feed.test.mjs tests/remote-intelligence.test.mjs collectors/hydrastack/*.test.cjs plus SQL classification assertions and a read as authenticated. After merge check the next scheduled remote run and hs_remote.dashboard. Do not re-run the original commit to verify this change.
