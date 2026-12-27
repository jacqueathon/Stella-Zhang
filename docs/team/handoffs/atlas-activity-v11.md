# Shaun Version 129 - Atlas Intelligence Engine V1.1

Branch xzacutionar/atlas-activity-v11 based on 9e86d15ed3eb3e3bca70a83fc61512919774b8fd. Exact checkpoint in PR.

## Boundaries

This is an independent private review inbox for the 95 employers in the operator panel. Existing jobs, workers, scoring, forecasts, social checks and schedules are untouched. Only the seven shared pages and allowlisted employer sites are requested. No paid API, login, profile collection, remote browser or uploaded artefact. Public announcement links may include social and video links from employer pages. Do not fetch the social pages directly. The project does not copy RSSHub or RSS LinkedIn App. No promise of full coverage or automated LinkedIn or YouTube search.

## Operation

The owner installs ops/atlas11/install.sql once in Supabase. Never replay on merge. The workflow uses the existing hydrastack-collector environment on the canonical public main branch. Only the isolated save step uses SUPABASE_URL and SUPABASE_SECRET_KEY to call the fixed project RPC. A workflow-file push runs a dry check. Manual runs default to preview. Scheduled runs save. At 02:17 and 14:17 UTC inspect employer sites, advertised feeds and partner, conference, award, campus and press sources. At 08:17 and 20:17 inspect shared RSS only. The Sunday morning run also checks available sitemap capacity for 2022 to 2025 links. Times are targets.

Review atlas11.coverage for blocked, partial, unavailable and empty sources. atlas11.runs contains source status and aggregate counts. atlas11.leads stores unique URL and label pairs per employer. Seen means discovery time, never publication. Keep all candidate labels private and treat them as untrusted text. Verify identity, timing, rights and role before any separate review decision. No downstream promotion. If adding employers reconcile panel.json, the private panel and guard counts first.

12 offline checks via python -B -m unittest from ops/atlas11. check.sql tests RPC access, retries, duplicate and host filtering and incomplete panels with rollback. Use the Actions summary for operational checks. No stored credentials or test output in Git. Set ATLAS11_PAUSED to true or disable only this workflow to pause. Eight submissions per rolling day maximum. Writes stop at the 8 MiB module budget or 440 MB database guard. No purges. Review capacity before any threshold change.
