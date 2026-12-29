# Hydra Intel V2.5 editorial review

Shaun (xzacutionar), Version 156, `xzacutionar/hydra-editorial-v25`. Based on ac22c50861f46b43704f22cbbe3c732c0ee5a96f after #202. The PR records the checkpoint and review status.

## Private operation

Migration `20261229042931_hydra_intel_editorial_v25.sql` was applied in the main Supabase project. Do not reapply it there. It depends on V2.4 and adds two RLS-protected tables and three security-invoker views. Only an authorised database operator can read the review material. There are no changes to the application, networking, job matching, model queues or scheduled workflows. The underlying timeline continues to use V2.3. The existing V2.4 evidence view also reflects the additions.

The initial review screened 736 distinct employer and URL pairs. Of those, 58 led to 47 separately supported facts for 34 companies. Article titles and dates are leads. Only the selected primary document or attributable reporting supports a fact. This does not verify every claim in the original headline. Multiple leads may identify one event. Twenty URLs left the V2.4 inbox through direct matches. Another 38 map to a different reviewed URL. At the initial checkpoint 678 leads remained unconfirmed. A keyword flag, an identity match or a similar title never promotes a lead automatically. Repeated-title detection is deliberately narrow. A disputed item stays out.

Run these checks in a trusted SQL session.

```sql
select review_lane,count(*) from hydra_intel.inbox_v25 group by 1 order by 2 desc;
select employer, built_at, draft->'pilot_review'->'current' as current_review
from hydra_intel.briefs_v25 where draft->'pilot'='true' order by employer;
```

All 96 employers had private drafts at review. All ten pilot companies had an individual review, dated selections, a caveat and an interview question. Five retained paired hypotheses. An employer can have meaningful context without a hiring explanation. Review adverse developments, alternate interpretations, employer identity and the distinction between third-party jobs and direct employment. No advice, rankings or personalisation. No user records are required.

## Refresh and review

- The views read current inputs. A change to evidence, comparison values or interpretations invalidates the previous pilot selection. Stale or mismatched snapshots hide it too. Review both sides of a disputed claim and check the primary source dates before changing a decision. Keep forecasts and earlier reports distinct from completed events. Check for updated facts before release.
- For next review, retrieve the employer and token for each unlinked lead from the private inbox. Use the original URLs in pending_v24 to investigate, joining on company_id and md5(url)=token. For pagination order by the original employer and qualified URL, never a masked output alias. Recheck inputs and duplicate URLs before running the transaction.
- From ops/hydra-evidence run `python3 prepare_review.py /private/review.json > /private/new.sql`. Review the resulting SQL and run once as a database operator. Keep all inputs, generated statements and exports outside Git. The private JSON object has a records array of new V2.4 reviewed sources with an extra tokens array for each source. Its notes array must cover every pilot employer. Each note contains employer, urls (one or two selected update URLs in display order), context, question and review. To replace any existing notes, include expected_checks mapping each employer to the actual checked_at value from pilot_review_v25. Use an empty records array for a notes-only review. Existing evidence corrections require separate review. Any mismatch aborts the batch.
- Run `check25.sql` after import. Export one draft per line as unquoted JSON from `select draft::text from hydra_intel.briefs_v25 order by company_id`. Run `python3 reader25.py /private/drafts.ndjson /private/new-review.html`. The HTML is a private snapshot. It contains internal notes even when they are visually collapsed. Never put this file or the private views into the app.

## Pilot integration

Next, prepare a separate publication projection for individually approved employers. Use only selected dated facts with source URLs, employer-level advert counts, caveats, paired possible explanations and a question. Require current evidence and an explicit release decision. Omit all notes, hidden HTML, lead metadata and unapproved employers from the response. Suppress the component when unavailable. Use the same component in both job detail themes. Test with permission boundaries, missing data, mobile layouts and both Explore Jobs and My Matches before release.

## Validation

Ran `python3 -m unittest discover -v` under ops/hydra-evidence (18 passed) and ops/hydra-timelines (15 passed). Local PostgreSQL replay via PGlite exercised 96 employers, 736 leads, mismatched tokens, mismatched citations, obsolete review timestamps, a notes-only refresh, stale snapshots and evidence drift. The local fixture used substitute URLs for aggregated news links. A Supabase rollback rehearsal preceded the atomic save. Verified the live counts and restricted access, then compared all live drafts with the local replay after normalising timestamps. Checked the offline reader at widths of 320, 390, 1024 and 1280 pixels. All employer selections, filters and search passed with no horizontal overflow, script errors or on-load network requests.
