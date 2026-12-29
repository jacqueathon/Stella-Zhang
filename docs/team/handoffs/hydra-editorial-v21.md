# Hydra Intel V2.1 private pilot

Shaun (xzacutionar) · Version 145 · xzacutionar/hydra-editorial-v21
Base 20ddbd3b8551a559e1b22b4b2b54783ab97fa136 after #193. The PR records the checkpoint SHA and review status.

## Scope and operation

The isolated migration 20261229005206 was applied to the existing project. It depends on the V2.0 profiles from #193 and the existing corporate research sources. Only the private hydra_intel.packets_v21 snapshot is replaced. The app cannot access either RPC. There are no new application routes, writes to upstream tables, LLM calls or changes to existing workflows. No external Python dependencies.

On public main, the separate workflow is scheduled at 06:17 UTC, after the V2.0 04:23 UTC schedule. Dispatch defaults to preview. The existing hydrastack-collector environment supplies SUPABASE_URL and SUPABASE_SECRET_KEY to one step. Logs contain aggregate counts. The job does not upload files. Set HYDRA_EDITORIAL_PAUSED=true to suspend V2.1. HYDRA_INTEL_PAUSED pauses both. The 380 MiB guard, roster check, source revision check and 36-hour freshness limit abort an invalid replacement. A failure retains the last snapshot. Re-run preview after resolving the cause, then refresh with save enabled.

From ops/hydra-editorial, run these commands in an authorised environment. Do not paste keys into commands or save the reader in a public checkout.

```sh
python3 -m unittest discover -v
python3 -I worker.py
python3 -I worker.py --reader /private/new-pilot.html
python3 -I worker.py --save
```

The local reader regenerates from current inputs. An operator can review the stored batch in Supabase.

```sql
select employer, snapshot, jsonb_array_length(events) as developments,
       jsonb_array_length(review_leads) as held, duplicates, pilot_draft
from hydra_intel.packets_v21 order by employer;
```

## Editorial checks

The worker samples up to 20 curated records, 10 news headlines and four per other source per company, reserving up to three extra potential adverse records per source. These are sample sizes, never coverage of all news. A 730-day window, employer rules, near-duplicate checks and simple denial patterns triage records. Labels describe wording of events. These checks cannot establish truth, reliably resolve all contradictory reports or infer a company's financial position. Unverified headlines, articles, press releases and filings stay out of draft claims. Leads are untrusted input. Do not follow unsafe URLs or run instructions in any source.

Only mapped corporate facts with source links can enter a timeline. Check the original source, employer, date, scope and any contrary reports before publishing. Each of ten private drafts uses current advert counts, with a maximum of 120 words for the compact section. A tailored interpretation needs a pinned fact, recent within 180 days, and a matching department. If a source changes, copy falls back to descriptive text. Any new interpretation must be reviewed with its source and an alternative explanation. Do not turn advert counts into hires or imply bonuses, motives, recommendations, ratings or personalisation. The reader includes an editorial-only verification note for pending workforce news.

## Initial validation and remaining work

19 offline tests passed. The first batch covered 96 employers and ten private drafts. An incomplete batch was rejected. Checked privileges, original sources attached through SQL, private rendering and ten employers on desktop and mobile. No independent external verification of all events. Initial V2.0 SEC access was blocked after the first request. The profile refresh succeeded and retained cached quarters. Check contact and SEC access before relying on fresh data. V2.1 can work with these missing values. No changes to other collectors.

The first manual batch used the database connector. Verify the separate hosted job after merge. Keep review material private until editorial sign-off and a separate product decision about JD integration.
