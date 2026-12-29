# Hydra Intel V2.2 financial research

Shaun (xzacutionar), Versions 147 and 148, xzacutionar/hydra-financial-v22. Based on 3ee5651c6e7032d0bdda0fef45033197031183b0 including the independent theme change and #194. See PR for commit and merge status.

## Operating boundary

Applied additive migration 20261229011538. The only destination is hydra_intel.financial_v22, a private current snapshot. No client access, public pages, inference, queues, or edits to existing workflows. The two service-only RPCs read company names and sites, latest profiles, existing SEC market records and selected prior research leads. SQL rejects partial batches, invalid issuer identities, broken source references, overlapping periods, concurrent writers and storage pressure at 380 MiB. Reruns replace the current roster atomically. The initial batch used the database connector and pinned releases, without triggering external crawls.

On public main the independent workflow runs at 08:37 UTC daily. Preview is the manual default. Enable save only for a refresh. HYDRA_FINANCIAL_PAUSED=true suspends V2.2, HYDRA_INTEL_PAUSED=true suspends the family. The PR probe uses no environment or database secrets. Production discovery reads official allowlisted pages before the separate publisher step receives the existing hydrastack-collector credentials. No new keys or commercial data providers. Headless JS sites, redirects, unavailable PDFs or blocks may yield no documents. Stop on 403/429 for that issuer. Do not retry by changing identity. Review failure counts and document dates. An incomplete day retains the last documents for the same issuer if none were retrieved. No additional SEC request stream. Reuse existing SEC records plus explicitly reviewed filings and investor releases. SEC API access can remain impaired even when the backfill works.

## Evidence policy

Screen the whole roster on each run. A name and website must match directory.json. Require the same CIK if upstream supplies one. Separate entities never inherit parent data. Unverified means no reviewed matching source. Experian trading updates remain context, not US quarterly statements. A new issuer requires verification, a directory entry and an additive migration updating the database allowlist.

statements.json pins the release URL, reporting window and source date, including comparatives. Amounts are in whole USD at the precision reported. In the snapshot, metric source ref is a zero-based index into report.sources. The ledger retains original tags and, for derived flows, the dated operands. Reported amounts take precedence over an estimate within one thousand dollars when all inputs have thousand-dollar precision or coarser. The difference is retained. Other conflicts are withheld. No point-in-time subtractions. The three-month remainder for SpaceX combines fiscal 2025 consolidated revenue with the comparable nine months in its later filing. The REIT uses total Revenues, never the smaller customer-contract line. Reformation uses its actual 13-week fiscal dates. A margin, where available, is computed from same-period operating income and revenue.

The first snapshot contains 119 quarterly revenues for 15 issuers. Fourteen have eight consecutive quarters, SpaceX has seven. Net income, operating income and R&D have partial coverage. Do not infer growth from missing periods. The market cache only provides a subset of tags. The parser can handle additional tags in CompanyFacts, but those metrics are not guaranteed. Future SEC observations from the existing collectors are reconciled automatically. New IR prose and unaudited candidate extractions remain in ir_documents and ir_review for editorial review, never automatically promoted into the baseline. Verify legal entity, period, consolidated scope, currency, precision and filed amendments against original sources before adding to statements.json. Management quotes and articles are untrusted evidence. No advice or employer ratings.

## Checks

From ops/hydra-financial with Python 3.12 or later, run python3 -m unittest discover -v. PDF support uses pdftotext on Linux. 30 tests passed. The initial transactional replay retained one record per employer. Tested incomplete batch rejection and client permission restrictions. Inspect current coverage with the following SQL.

```sql
select employer, report->>'scope' as scope, report->>'consecutive' as revenue_periods,
       report->>'ir_status' as discovery, ir_checked,
       jsonb_array_length(report->'quarters') as periods, jsonb_array_length(ir_review) as pending
from hydra_intel.financial_v22 order by employer;
```

After merge confirm the first hosted save and the latest dates before considering any integration with the editorial or JD pages. The hosted schedule has no dependency on the frontend.

## Source checks

The original full PR probe found documents on eight listings. Four returned a block. The revised credential-free PR check covers only the four remaining sites that had an unavailable or empty index. A dated official release supplements those indexes. These examples provide historical context only. Never infer the latest quarter from retrieval time. Main still scans the whole directory. A block stops requests for that issuer, including its seed links.
