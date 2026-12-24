# Shaun Version 69 | Personalised priority contacts

xzacutionar/personalised-directory, based on 84df751 after #101. The PR records the checkpoint SHA.

## Data boundaries
HydraStack already has the additive priority_directory migration. Do not replay it there. Initial public facts were imported separately, with per-row links and check dates. The first 16 speakers were named with affiliations in the 19 December event catalogue. Two more analytics speakers came from Merage's AI Mini Workshop and Digital Leadership Series pages. Four leadership entries came from Edwards' corporate leadership page. The six bundled BDashh contacts remain unchanged. No import of email addresses, contact graphs or personal notes. A programme listing does not establish attendance, alumni status, hiring responsibility or referral availability.

Signed-in users read up to 500 published records ordered by observation date. Anonymous users cannot query this table. Only the server writes. Ranking is per session in the browser. It reads customer profile fields, active saved job records, and the existing six-result live shortlist when refreshed. No new private profile copies, search calls on load or model jobs. User-entered contacts remain first. Source-only fallback when a contact has no reasons. Unavailable feed falls back to the bundled snapshot. Saved directory references depend on stable public IDs. Watch the 500-row window before expanding coverage; older saved records can be unavailable when offline or outside that window.

## Review and operation
After merge, check two test accounts under Network > Priority contacts. Refresh matches, save a job, compare reasons, open the source, switch views and confirm bookmarks and the event plan still work. Atlas searches remain explicit. No profile leaves the browser for this ranking.
The independent workflow runs at 13:43 UTC. Manual dispatch defaults to preview. Inspect per-source counts, then opt into publish on main. Uses existing SUPABASE_URL and SUPABASE_SECRET_KEY only during upload. Check the authenticated count and checked_on dates after publishing. Set PRIORITY_DIRECTORY_PAUSED=true to pause only this workflow. Revert the client changes to roll back the UI, retaining the table and user data.
Discovery checks up to ten event URLs per UCI calendar plus Edwards and Ingram Micro leadership pages. Bounded extraction can yield zero. No inferred contact details, employee ownership, automatic deletions or scraping LinkedIn. Older observations are downweighted after 120 days. Suppress incorrect entries with published=false. Review employer changes and stale facts. Directory IDs use name and employer and can conflate namesakes. Review any collisions before scale-up.
Jordan's pilot remains separate and disabled. Follow collectors/network-plan/README.md for the local synthetic checks. Never send a database service key or account profiles to an LLM worker.

## Validation
Ran node --test tests/*.test.mjs on the focused checkout (81 passed), python -m unittest discover -s collectors/directory (3 passed), syntax checks, a local Node render harness with simulated profiles and the seed rows, and Supabase role/row checks. No hosted workflow run or signed-in browser test before merge.
