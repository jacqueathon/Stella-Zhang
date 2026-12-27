# Shaun Version 126 - Prepare private V10 matched narrative lab

Branch xzacutionar/z2-v10-private-lab based on e4a1fd28916eb3dac1d48bde7f30eaa74bef381b. See PR for checkpoint. This experiment must remain separate from the installed worker and public product.

## Operator procedure

1. Use a separate directory outside the installed worker. No package installs or API credentials required. Run python3 -m unittest -v under ops/z10. On Windows the launcher equivalent is py -3 -m unittest -v.
2. An authorised operator can run development.sql as a read-only query in the existing private database. It requires z2_v95, z2_v95_research and z2_watch95. Save its rows as a private UTF-8 JSON array with nested arrays intact, outside Git. Never share a database key. The query does not refresh the cache. Missing or old history is omitted.
3. Run py -3 lab.py C:\private\sample.json to preflight without inference. Freshness is relative to the snapshot for reproducible tests. Generate a new snapshot for current vacancies. Do not pass user profiles or arbitrary untrusted exports.
4. Only when the other PC work has stopped and the operator requests a development trial, run py -3 lab.py C:\private\sample.json --run C:\private\new-results.jsonl. The default first three cases are Discord, Vast and Liquid I.V. in SQL order. Limit is 1–6. This uses the shared local Ollama GPU and can displace loaded models. No model installation, retries, schedules, remote connections, uploads, sync, publication or service changes. A model error stops after that pair. Keep results local with restricted file permissions. A new output path is required for each run.

## Interpretation

This is development, not a blind holdout. Qwen 2.5 14B selects a contiguous duty and optional source. Gemma 4 12B writes the advice. GPT-OSS 20B scores independently of the writer's own judgement. Only loopback Ollama is used. A gets the full cleaned posting with metadata. B offers dated scoped facts to the selector and sends only one selected event downstream. Workplace questions stay separate from model-written advice. Department counts are descriptive, never a forecast. No automated applicant-fit claims, historical peer rankings or vacancy causation. B can properly omit a recent but irrelevant development.

Review Discord for relevance to advertising, Vast for a possible mismatch between food operations and avionics, and Liquid I.V. for invented schedules. Read the original duty, full posting and linked source before approving any conclusions. Check whether the proposed work sample and interview question follow from the same task. Compare like-for-like jobs and report event availability, actual use and abstention separately. Repeated development examples are never unseen.

Scores out of four are weighted by accuracy (30), advice (25), company context (20), role specificity (15) and writing (10). Company is omitted from the denominator without a selected event. Scores with different denominators are not equivalent. Style alone does not trigger a hold. Failed exact source checks, any reviewer factual flag, inconsistent advice or weak relevance prevent review eligibility. A human must check meaning, timing, scope, causal language and numeric context. Numeric token matching is only a backstop. Technical errors and insufficient evidence are separate outcomes, never passes. No publish path. Hashes record submitted payloads, not proof of full token ingestion. Verify context and schema support on the actual PC.

## Verification

Eight offline unit tests using mock model replies and failure injection passed. Read-only SQL sampled 95 employers. 94 recent listings, 59 of those with dated context. Three live records passed local input preflight. No actual inference or production release. No dependency on a V9.5 worker upgrade.
