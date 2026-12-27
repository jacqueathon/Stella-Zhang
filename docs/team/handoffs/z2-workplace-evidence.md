# Shaun Version 123 - Private workplace research notes

xzacutionar/z2-workplace-evidence from 797ea1dbf2b5f8d01455787df2f1ab4c7ccf6feb. See PR for checkpoint. Depends on the private panel from PR 160 already present in Supabase. Do not reapply schema.sql. No raw comments, employee identifiers, dataset, credentials, scheduled collectors, frontend changes or LLM inputs included. Research only. Keep separate from model training, publishing and ratings. Check rights and source freshness before any further use.

Reviewed one sample per link or recorded why it could not support a question. Indexed search extracts are partial. Directory samples can change. Missing dates stay null. Multiple pages may represent one experience. Questions are exploratory and must be checked for job family, site and recency. No attribution to a particular vacancy.

In ops/z9/workplace, python3 -B -m unittest runs offline. notes.py accepts the original private analyst JSON via stdin and ISO observation date as first argument. Its output is private SQL. Duplicate URLs are skipped. report.py reads a private JSON object with names from the panel and rows from research_notes and emits standalone HTML. Keep inputs and exports outside Git. No crawler or public API. No cross-site inference of identity.

Verified all 261 existing references, 19 additions, 95 companies and 214 entries with questions. Three unit tests and four JavaScript filtering checks passed. Browser rendering unverified in the local environment.
