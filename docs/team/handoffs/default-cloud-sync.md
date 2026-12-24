# Shaun Version 62 — Default cloud progress sync

Branch xzacutionar/default-cloud-sync; based on f851795, Shaun Version 61. The user requested automatic sync rather than per-device enrolment.

A signed-in workspace now initializes cloud sync automatically if there is no explicit saved preference. It makes the original device recovery copy atomically before accessing the remote progress RPC. A previously paused browser (including restore) stays paused, with a Resume cloud sync action. Reconciliation, offline retries, version checks and conflict review remain unchanged. The demo, résumé uploads, imported connections, matching profile and matching algorithms retain their existing boundaries. Account entry, homepage FAQ and documentation explain automatic account sync. No SQL migrations, workflow changes or collector changes.

Validation: node --test tests/*.test.mjs (233 pass); CHROMIUM_PATH=/tmp/chromium python tests/account/progress-browser.py (automatic first and second session, saved job and application status, task completion, pause/reopen/resume). Added checks for recovery before upload, explicit pause persistence, restore before first sync, and cancellation on account switch.

No production customer data was modified by these tests. A real authenticated production two-device test still requires a test account.
