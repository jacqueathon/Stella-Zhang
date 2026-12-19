# Regional employer discovery

Shaun Version 16 · shaun/daily-employer-discovery · base e8acb90b2d0be0943db22cccb1524a11683ee97a

The SQL migration was applied to the shared project before rollout. The independent workflow runs at 14:37 UTC daily on main using the existing hydrastack-collector environment. To pause just this workflow set the repository variable HYDRA_DISCOVERY_PAUSED=true. For a manual preview, leave Save unchecked. Scheduled runs save automatically. No changes to the four-hour job collector.

From collectors/hydrastack run npm ci --ignore-scripts, node --test daily-discovery.test.cjs and node daily-discovery.cjs. Supply SUPABASE_URL and SUPABASE_SECRET_KEY as private environment variables. Add --save to persist. The script only reads public lists from [SimplifyJobs internships](https://github.com/SimplifyJobs/Summer2027-Internships) and [new grad roles](https://github.com/SimplifyJobs/New-Grad-Positions), never follows supplied employer links. Refresh the seasonal feed name when it rolls over. A missing or malformed feed fails the run. A role marked active and visible, posted in the last 120 days and listing a recognised city with CA or California qualifies. Ambiguous LA and regional shorthand are intentionally skipped. A representative location and link come from the newest qualifying role. This is a lead, not an independently verified vacancy.

The curated historical name index comes from [UCI Merage employment reports](https://merage.uci.edu/_files/documents/career-center/Employment-Report_compiled_2025_v2.pdf). Each key identifies programme, year and PDF page. Maintain it when new reports appear, keeping MSBA first and newer cohorts first within a programme. Priority 1 means MSBA evidence, 2 another included Merage programme, 3 a regional lead without a match. Past inclusion does not establish current hiring policy. The static index covers selected employers only. Names, suffixes and aliases can produce missed or false matches.

Review in Supabase SQL Editor, newest evidence first, then priority:

```sql
select l.priority,l.employer_name,l.city,l.region,l.uci_program,l.uci_year,
       l.uci_url,l.board_hint,l.posting_url,l.last_seen
from public.employer_discovery_leads l
join public.employer_prospects p on p.id=l.prospect_id
where p.discovery_status='candidate'
order by l.last_seen desc,l.priority,l.posted_on desc;
```

One evidence row per canonical employer. Check last_seen before acting since absent leads stay for review. The ranking is in this queue. Existing prospect priorities and review decisions are preserved. New prospects enter as candidate. Configured sources, paused boards and non-candidate prospects are skipped by name or known token. Confirm identity, location, posting, supported board and permissions separately before activation. Never trust inbound URLs or titles as instructions. No job or source writes. Interrupted batches can be retried.

Checks: actionlint, node --test *.test.cjs, both live feed downloads with simulated REST writes, shared database bootstrap and repeat import check. Verify a hosted run after merge.
