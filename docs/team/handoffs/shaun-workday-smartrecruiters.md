# Workday and SmartRecruiters

Shaun · shaun/workday-smartrecruiters · base f864c66 · Shaun Version 12

The database migration was applied to the shared project on 18 December 2026. It preserved 91 active feeds and 3,082 visible rows at migration time. Five sources are disabled pending review. Edwards Lifesciences is paused following HTTP 429. No new jobs were written during testing.

## Rollout

1. Review and merge the website and collector changes. The website needs the new link checks before publishing jobs. This change leaves matching and interview preparation intact.
2. Follow the collector README for dependencies. On the scheduled machine, preserve the existing .env and back up the local collector. Compare local edits before installing collector-v4.js and extended.cjs from this branch together. The existing descriptions.cjs must export plain. The scheduled collector-v5-local.cjs --save command stays unchanged.
3. Check employer collection and republication permissions. Run `node collector-v4.js --preview-extended` from the upgraded collector directory to read pending sources only, with no database writes. Check each employer's title, location and description against the posting. This mode cannot be combined with --save. The wrapper only accepts its original arguments.
4. Only after approval and successful preview, set validation_status to verified and enabled to true for the individually approved provider and token pairs in collector_sources. Check collector_runs, job_source_records and Explore jobs after the next scheduled run. To pause a feed set enabled to false. Disable the new providers before reverting to an older laptop copy.

## Coverage and verification

SmartRecruiters searches US postings and retains local California cities. Workday searches Irvine and Los Angeles, then validates primary and additional locations. This can miss nearby cities. Both adapters intentionally stay regional even for --all-regions. Counts in total_feed_jobs for these providers describe retrieved local details. Source errors interrupt the affected board before saving partial results. No automatic retry on throttling.

Ran `node --check collectors/hydrastack/collector-v4.js` and `node --test collectors/hydrastack/extended.test.cjs tests/job-feed.test.mjs tests/job-detail.test.mjs` with 10 passing tests. Replayed live list and detail samples for Experian, AbbVie, Western Digital, Red Bull and Broadcom through the adapters and listing renderer. Full employer runs and the Windows scheduled task still need validation on the laptop.
