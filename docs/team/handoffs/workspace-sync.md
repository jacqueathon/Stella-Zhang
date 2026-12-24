# Account progress sync

Contributor xzacutionar on xzacutionar/workspace-sync. Base b861fd6 including company packages and the daily article workflow. See the PR for the checkpoint SHA.

The additive SQL migrations are installed on HydraStack. Do not replay it there. The browser feature requires review and deployment. Keep all older profile migrations intact. A single owner-scoped private snapshot (2 MiB limit) uses revision checks across all progress sections. The authenticated RPC binds the requested owner to auth.uid(). Matching, job retrieval, demo persona storage, AI weights and scheduled collectors have no new dependencies. The application tracks status separately from board columns.

Enrol each browser explicitly. Local drafts commit before sync. Sync runs on dashboard opening, focus, reconnect, after edits and every minute while visible. A dialog can defer sync until close. Failed writes retry while the dashboard is open or at next sign-in. Edits in different fields merge. Same-field conflicts require a choice. Original local recovery copies are per browser, with no server version archive. Never clear storage to resolve conflicts. To roll back, revert the client PR and keep database rows. Export pending progress first.

The initial insights are local summaries, due reminders and the existing on-demand planning tool. No email, push delivery, behavioural telemetry, new AI training or background service. Company packages and resume text remain local. Transient people searches remain ephemeral. Employer links can expire.

## Verification

Run node --test tests/*.test.mjs and CHROMIUM_PATH=/path/to/chromium python tests/account/progress-browser.py. The latter loads the real dashboard in two browser contexts with a simulated RPC. For isolated SQL tests create a disposable PostgreSQL database with a service_role role, then load tests/account/local-auth-fixture.sql, both progress migrations and tests/account/progress-sync.sql. Never run the fixture in production.

Before launch, test the preview with two synthetic signed-in accounts and separate browser profiles. Verify sign-out, pause, manual restore, export and import, a simultaneous edit and an offline reconnect. Check no account can read the other account's data. Review customer migration consent and check the dashboard in mobile layouts.

## Integration after Mike Versions 8 and 9
Merged current main (b743060) into the task branch without overwriting the event-contact preset or matching. Contact event identifiers survive progress reconciliation. The current production URL is https://hydrastack.vercel.app/; README and FAQ use the canonical domain and opt-in storage boundary. All 229 Node tests passed, plus the two-context Chromium browser test with synthetic RPC. Live database read-only checks confirmed the progress RPC and RLS are installed, authenticated direct table access and anonymous RPC are denied, and no synced rows exist. No migrations were replayed; no user rows or collector schedules were changed. A real authenticated end-to-end production test remains pending.
