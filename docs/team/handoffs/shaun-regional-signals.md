# Shaun Version 17 · Regional discovery
Branch `shaun/regional-signals` from main `983dd4a`. Review before merging. Commit recorded in the PR.

## Operation
After merge, the existing daily 14:37 UTC workflow also runs a separate regional job. Manual runs preview unless Save is selected. HYDRA_DISCOVERY_PAUSED pauses both discovery jobs. Four-hour collector, matching, historical jobs and active feeds are untouched. The migration was applied to the connected Supabase project and initial records loaded. Apply it before enabling saves on other projects. Only service role has table grants among API roles.

Review these queries in Supabase SQL Editor. Match names against the prospect registry and verify employer identity and official careers URLs before enabling feeds. Name collisions are possible. A missing prospect_id only means the daily discovery join did not supply one.

```sql
select * from public.regional_employer_review order by priority, employer_name limit 100;
select * from public.employer_signals where source='dol_lca' order by period desc, certified_lcas desc;
select platform,title,employer_name,location,posting_url,last_seen from public.external_job_leads order by last_seen desc;
```

## Limits
- Reviewed Winter 2026 and STEM 2025 UCI fair rosters preserve event URLs. Some archived PDFs may be unavailable. Check workflow summaries for new fair PDFs, verify exhibitor names and update uci-fairs.json. Participation alone cannot confirm hiring.
- Latest DOL disclosure, certified H-1B filings by primary worksite county. Up to 100 corporate or selected institutional names per county with campus names first. No approvals or job-specific sponsorship inferred. One row per normalised name, county and release, retaining the highest count among aliases. Never sum overlapping releases. New workbook schemas require parser review. Already loaded releases are skipped.
- LA City queries recent registrations in sectors 51, 52 and 54. Huntington Beach rotates a sample from the active licence report. Up to 100 corporate names per directory, no owner or address fields saved. Observation dates reflect ingestion, not hiring activity.
- Indeed checks robots before each search path, alternating analyst and internship by UTC day for Irvine and Los Angeles. Only public search cards. No detail fetches or authentication. LinkedIn uses public index metadata only. Optional BRAVE_SEARCH_API_KEY in hydrastack-collector enables two daily index queries. Only configure with permission to retain results and approved API costs. No LinkedIn credentials needed. Source blocks, empty pages and missing key appear in the summary. External references are private, unverified and may be stale. Keep them out of training, forecasts and the public feed. Check employer sites independently.
- Tests passed locally with node --test *.test.cjs and actionlint. Public source preview exercised both directories, DOL, UCI rosters and Indeed. Tested LinkedIn parsing with public indexed titles, no live Brave API test. Trigger a manual preview on main after merge to check runner network access. Revert the workflow change to stop this job independently and keep stored evidence.
