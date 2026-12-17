# HydraStack collectors

These Node.js scripts run separately from the website. Use Node 24 and run all commands from this directory. There is no scheduler in this change.

## Set up locally

```sh
npm ci --ignore-scripts
npm ci --prefix v52 --ignore-scripts
node --test checkpoint.test.cjs
```

For database access, use an authorised server environment and a local .env file with SUPABASE_URL and SUPABASE_SECRET_KEY. Keep the secret off the client and out of Git. For checkpoint uploads also set CHECKPOINT_PROJECT_REF to the target project reference. Use the project URL without a trailing slash. Prefer an isolated development project when testing.

## Discovery

Run only against sources you have permission to access. These commands read employer_prospects and write local JSONL files. The two numbers are the batch size and offset. Each script reads up to 1,000 prospects before batching.

```sh
node collector-v5-local.cjs --discover 10 0 greenhouse
node collector-v5-local.cjs --discover 10 0 lever
node collector-v5-local.cjs --discover 10 0 ashby
node v52/careers-v521.cjs 10 0
```

The board probes derive a possible token from the employer name. Confirm ownership and collection permissions before enabling a source. A missed token does not rule out a vacancy. To inspect a known board without database access, use `node source-test.js greenhouse spacex`.

Website discovery uses seed URLs, stored websites or an optional local Report.csv. Match ACCOUNT NUMBER to the licence number in prospect notes and use WEB PAGE for the domain. The scanner checks robots.txt and extracts static links. Redirects, script-rendered sites and access restrictions can leave gaps. The offset applies to the filtered queue with starting URLs. The original v52/careers.cjs and collector.js are retained for reference.

## Archive completed reports

After all scans stop, check that only intended reports are present. Run `node checkpoint.cjs` to validate local files offline. Run `node checkpoint.cjs --save` to archive them in the existing discovery_checks table. Files must be named careers-TIMESTAMP.jsonl or discovery-PROVIDER-TIMESTAMP.jsonl with numeric timestamps. Each line needs a prospect UUID in id and a status.

The uploader sends batches of 50 and compares each stored row with its input. The unique key is (report_file, line_no). A retry skips existing keys and checks the saved contents. A mismatch stops the upload. Earlier batches may have succeeded. Keep originals, investigate any differences and retry unchanged reports. Separate test files remain separate observations.

## Collect jobs

Use `node collector-v5-local.cjs` for a preview via collector-v4.js. This reads enabled, verified collector_sources. Only use `node collector-v5-local.cjs --save` when authorised to update companies, collector_runs, jobs, job_source_records and job_snapshots. This is separate from archiving discovery. No command here automatically approves newly discovered feeds.

## V6 job intelligence

The existing collector-v5-local.cjs --save command delegates to collector-v4.js. Keep those names for the existing schedule. Use both npm ci commands above, including v52 for the HTML parser. The database archives revisions and extracts keyword evidence even without a model. The enhanced Lever adapter only fills missing sections on a fresh collection. Never run both old and new scheduled copies.

For optional local LLM processing, install Ollama on the collector host, choose a local instruction model that supports structured output and a 16K context, and check its exact installed name with ollama list. Use a local-only model and disable Ollama cloud features. Use the same Windows account as the scheduled collector. Keep the following settings in the local .env alongside the server credentials, replacing the example tag with the installed name.

```dotenv
HYDRA_AI_MODEL=qwen3:4b
HYDRA_AI_BATCH=1
```

Test one real revision with node analyse-jobs.cjs. This writes evidence to Supabase. Confirm the employer text, extracted fields and timing in career_feed.job_versions before increasing the batch (1–100 per run, default 5). With these settings a successful --save run also processes up to one batch. To process a backlog run the standalone worker again. No job seeker profile is sent to the model. The worker only sends the cleaned listing to the loopback endpoint. Unknown or malformed output fails validation. Exact excerpts can still be misclassified or incomplete, especially with long postings. The site also shows the original cleaned posting for comparison.

Claims expire after 15 minutes. After four unsuccessful claims inspect attempts and retry_after in the private table before resetting the affected attempt counts as an administrator. A model error ends the current batch with a non-zero exit code. Jobs already saved remain intact. Removing HYDRA_AI_MODEL turns off automatic LLM processing.
