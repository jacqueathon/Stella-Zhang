# Hydra Intel V2.0 | Shaun Version 144

Shaun (xzacutionar), branch xzacutionar/hydra-intel-v2. Base f988112d4f7bba20555529ec2ad334941a0b38ee.
The PR records the checkpoint SHA and merge state. No dependency on other task branches.

## Operations

The additive Supabase migration 20261229002615 was applied once. The first refresh used
existing SEC observations labelled seed. New installations need the existing jobs,
companies, z2_v95.department, atlas18 and atlas_intel sources and the migration before enabling writes.
The service-only RPC reads those sources and writes only hydra_intel.profiles and hydra_intel.daily.
Daily rows expire after 90 days. At 380 MiB across databases refreshes stop.
No work queue, models, matching logic, application routes or other workflows change.

The public main workflow runs at 04:23 UTC daily and on main pushes changing its YAML.
Manual dispatch defaults to SEC collection only. Use save to refresh profiles.
Set repository variable HYDRA_INTEL_PAUSED=true to stop future runs. No need to delete data.
Uses the existing hydrastack-collector environment, SUPABASE_URL and SUPABASE_SECRET_KEY.
Keep the key confined to the publisher. Configure SEC_CONTACT with a monitored email.
On a block, review SEC contact and request limits before retrying. Cached quarters remain
available for the same issuer on a failed fetch. Inspect sec_status and financials_updated.

## Interpretation

One profile per current company, including employers without filings. Active adverts and
first observations in seven days describe listing activity. Department is inferred from
the title. Keep unknown visible. Compare with the exact day 28 days earlier only where
both snapshots have reliable source coverage. The daily table also stores department mix.
Evidence contains up to five dated sources, prioritising curated facts over headlines.
Check URLs before drawing conclusions. Neither a hiring motive nor a bonus is established.

Only exact roster names matched to reviewed SEC CIKs are eligible. Keep issuers.json
and the SQL registry in sync via a new migration when adding issuers. Never substitute
a parent company or JV partner. SEC CompanyFacts USD values retain source accession,
tag, filing date and period. Latest filing wins per metric. Up to six reported standalone
quarters are retained. Annual and cumulative figures are excluded. Missing Q4 periods
require further work before modelling six-quarter momentum. Run this continuity check
as an authorised database operator before using any trends.

```sql
with periods as (
  select employer,(q->>'end')::date ending,
    (q->>'start')::date - lag((q->>'end')::date) over
    (partition by company_id order by q->>'end') as spacing
  from hydra_intel.profiles cross join lateral jsonb_array_elements(quarters) q
)
select employer,max(ending) latest,count(*)=6 and bool_and(spacing=1) as consecutive_six
from periods group by employer order by employer;
```

## Verification

Run python3 -m unittest -v test_intel in ops/hydra-intel. Six offline tests cover revisions,
periods, gaps, issuer identity, destination and rate limits. Transactional checks verified
96 same-day rows after two runs, 11 histories retained during an outage and no anonymous
or authenticated RPC execution. Initial production snapshot included 5,417 adverts,
86 employers with dated evidence and 11 with quarterly data. No consecutive six yet.
Check Actions and the private profiles after merge for live SEC coverage.
