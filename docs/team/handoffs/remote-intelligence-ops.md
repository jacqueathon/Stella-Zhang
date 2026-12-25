# Remote jobs, education evidence and operations

Shaun Version 82 on xzacutionar/remote-intelligence-ops starts from 70f3e13 (PR #116). The PR records the checkpoint SHA.

## Running and stopping

The production migration 20261225045350 has already been applied. Do not replay it. On a new installation apply the guard, directory and metrics prerequisites first. Only the new schema, named RPCs and report schedule are added.

After merge, open Actions → HydraStack US remote jobs. Run manually on main with Save unchecked for preview. For writes, Save and the existing HYDRA_COLLECTOR_ENABLED switch must both be true. Scheduled saves run at 01:37 UTC and every four hours thereafter when that switch is true. The existing hydrastack-collector environment supplies the credentials. Set only HYDRA_REMOTE_PAUSED=true to stop remote runs. Never disable the shared switch to pause this feature.

The independent collector reads enabled verified Greenhouse, Lever, Ashby and SmartRecruiters boards. Workday and other providers stay on their own schedules. It honours HTTP failures by leaving the board unchanged until another run. Inspect rejected hosts and partial failures before counting board coverage. Public ATS location fields can disagree with restrictions in descriptions. Generic remote without a US signal is omitted. California requires specific evidence. Confirm residency, sponsorship and eligibility on the employer page. A national listing may still be open to California applicants.

Explore jobs defaults to the regional list. Choose a remote collection and press Search. Check company, keywords, H-1B filters, details and saving. New remote records bypass regional matching and AI queues. Each complete scan keeps links to immutable versions. A later successful empty scan removes listings from current results only. The 24-hour freshness limit never deletes history.

## Private operations dashboard

Use the project owner's Supabase SQL Editor. Each panel is a separate read. No customer or browser service key is needed. Daily UTC reports at 06:27 retain the summary, alerts and trends. Remote runs emit GitHub warning annotations. No outbound notifications have been configured.

```sql
select * from hs_remote.dashboard;
select generated, alerts from hs_remote.alerts order by generated desc limit 14;
select employer, through_utc, previous_three, latest_three, discovery_change,
       prior_inventory, latest_inventory, inventory_change, signal, min_samples
from hs_remote.trends order by discovery_change desc, employer;
select c.employer_name,c.provider,s.observed,s.listed,s.selected
from public.collector_sources c left join hs_remote.latest s on s.source_id=c.id
where c.enabled and c.validation_status='verified'
and c.provider in ('greenhouse','lever','ashby','smartrecruiters')
order by s.observed nulls first, c.employer_name;
select generated,dashboard,jsonb_array_length(trends) as employers
from hs_remote.reports order by generated desc limit 14;
```

Review stale coverage after 10 hours. Before the first complete run, partial coverage is expected. Check guard freshness, prior failures and stuck runs separately. To retire reports independently unschedule only hs-remote-report-v1. Keep the schema and history intact.

## Interpretation

Trends compare two consecutive blocks of three complete UTC days from existing regional scans. Require at least two scans per day, exclude initial inventory from first sightings and omit insufficient observations. Inventory is the last count each day. Both measures must move together for a directional label. Collection changes can distort these signals. They do not measure hires or predict hiring. Remote listings are deliberately excluded from this baseline.

Network recommendations reuse the existing school weight once per match. Two reviewed records link to UCI and MIT pages. Extend the map only with explicit education evidence after verifying the directory ID, name and organisation. Employment alone never qualifies. No changes to Jordan's worker or personal data.

## Checks

Run from the repository root with Node 24 after installing existing locked dependencies in collectors/hydrastack and its v52 directory.

```sh
node --test collectors/remote/*.test.mjs tests/job-feed.test.mjs tests/remote-intelligence.test.mjs collectors/hydrastack/*.test.cjs
node --check dist/account/account.mjs
node --check dist/app.mjs
```

21 checks passed locally. The pilot used five recent public board responses and saved 20 remote records. Repeating an identical save under rollback kept five scans and 20 observations. Anonymous reads, customer saves and customer operations access were denied by grants. The full Actions run and signed-in production UI still require post-merge verification.
