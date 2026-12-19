# Atlas alternative data

Shaun Version 28 on shaun/atlas-collectors from 0bc5e36. The PR records the exact commit.

## Operation

The shared project already has phase2.sql (20261219063131) and ingest.sql (20261219063941). On a fresh installation with the HydraStack companies, jobs and employer_signals tables, apply these once in that order from collectors/atlas. Keep atlas_intel private. Only the backend service role can call the collector RPC among API roles. Never put credentials in the website.

On main, Atlas alternative data runs daily at 13:43 UTC with the existing hydrastack-collector environment and SUPABASE_URL, SUPABASE_SECRET_KEY and SEC_CONTACT_EMAIL secrets. The contact goes only to SEC. Manual dispatch defaults to preview. Enable Save for a write run. To pause future runs set ATLAS_COLLECTORS_PAUSED=true at repository level. No Windows task or Ollama dependency.

Run python -m unittest -v and python collect.py from collectors/atlas with the workflow dependencies installed. Preview requires backend access to read the roster. In save mode the last step reports failed or partial feeds after saving successful batches. Review the Actions summary and the SQL below. Retry by starting another run. Batches are atomic, with run IDs guarding retries. Document URLs and metadata hashes guard later runs. Different syndication URLs can still describe one underlying event.

## Coverage

Queries all current company names. Google News RSS and a wire-domain search plus PR Newswire RSS yield headline matches. Wire mentions may be about a partner. SEC uses direct issuer IDs in feeds.py, with serial requests. Add verified CIKs there as coverage grows. California EDD WARN matches normalised legal names in the current detailed report only. Workbook links use a synthetic fragment identifying a notice. Inspect the sheet if the link opens at the beginning. A missing match is not evidence of no layoffs. Changes to the EDD workbook format, publisher feeds or rate limits can affect coverage.

Keep at most 20 candidates per employer per category per run, using a 120-day lookback when publication time is available. Undated observations retain null publication times. The initial live pilot saved one per matching pair from fetched snapshots. No articles, profile data, verified hiring signals or forecasts are produced. Phase 4 should check entity, date, source rights and corroboration before approval. The public feed is unaffected.

~~~sql
select run_id,channel,outcome,count(*) employers,sum(matched) candidates,max(checked_at) latest
from atlas_intel.coverage group by 1,2,3 order by latest desc limit 30;

select c.name,a.kind,v.title,v.published_at,d.canonical_url
from atlas_intel.candidates a join public.companies c on c.id=a.company_id
join atlas_intel.document_versions v on v.id=a.version_id
join atlas_intel.documents d on d.id=v.document_id
order by a.discovered_at desc limit 50;
~~~
