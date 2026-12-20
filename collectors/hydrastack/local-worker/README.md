# Atlas local worker | review only

## Offline pilot

Use Windows PowerShell on the gaming PC with Ollama open. Put worker.py, evidence.py and pilot.json in the same folder under HydraStack-AI. From that folder run

    ..\.venv\Scripts\python.exe worker.py

No packages to install. This checks all three installed model tags first. Uses only loopback Ollama, unloads each model after each call and writes Atlas-6-1-results.zip beside the script after each headline. Each rerun replaces the prior local output. Wait for the final summary. A stopped run can leave a partial ZIP. It contains only the processed source headlines, draft fields, quotes and triage reasons. No uploads. Ctrl+C stops the client.

The repository includes fictional test headlines. The separately distributed offline pilot uses three unverified leads from the Atlas 5.9.1 sample. Check that the Anduril item does not acquire an invented hiring quarter, the Hadrian funding item does not turn into confirmed local jobs and the SpaceX Bastrop County item is not labelled as OC/LA. The fourth item is fictional and tests whether a clear recruitment headline reaches source verification. Review all twelve model readings. Quote matching cannot prove interpretation.

A hold is expected for an unsupported claim, a non-local event, an ambiguous site or an incomplete model response. Open review.json and distinguish a failed model from a completed triage. The pilot recognises only a small list of sites and phrases. A hold does not prove the absence of jobs. Even a positive control only requests source verification. No headline authorises a forecast.

## Optional queue after team approval

For a new database apply queue.sql once, then apply all-employers.sql. The shared project already has both. This is separate from PR 78. The unauthenticated API role can call two restricted functions, both require a separate high-entropy credential. No tables or customer profiles are exposed. Do not use a Supabase secret key or service role key on the PC. The queue is inactive until provisioned.

After verifying the pilot, run .\Schedule.ps1 in Windows PowerShell 5.1 under the Windows account that runs Ollama. Use the project's publishable key only. The script generates a worker token and saves it using Windows user-scoped encrypted credential storage. It prints only the SHA-256 digest. An authorised operator registers the 64 hexadecimal characters in Supabase once, replacing DIGEST below. Only one worker credential is supported. Do not replace an existing registration without coordinating.

    insert into atlas_intel.worker_access(token_hash,expires_at)
    values (decode('DIGEST','hex'), now()+interval '30 days');

Type ENABLE after registration to install a limited 9 pm daily task for the signed-in account. If you exited before registration, run Setup again. Keep the folder in place. Test with .\Schedule.ps1 -Mode Run. Maximum 10 items per run. GitHub continues collecting independently. If the computer was off the next run reads pending work. Throughput is capped, so review backlog growth. To stop scheduling run .\Schedule.ps1 -Mode Remove. To revoke access delete the matching digest from atlas_intel.worker_access and remove the local credential file from LOCALAPPDATA after revocation. Renewal requires a deliberate new registration or expiry update.

The all-employers.sql migration replaces the original three-name restriction. Every company in the collector roster can enter the queue when a dated news or press headline of at most 400 characters is available. The migration seeds eligible rows and each authorised claim catches up new arrivals. The company and document version pair stays unique. The same article can be relevant to multiple employers.

Never-served employers go first, followed by the least recently served. Active leases count as turns. Hiring keywords break ties ahead of publication time. These keywords only affect order. For a single sequential worker this spreads a batch across employers where possible. Multiple concurrent workers can still select different items at one employer. The nightly limit remains unchanged. A company without eligible evidence receives no placeholder. Reverting the selector alone would not remove queued rows, so restrict both insertion and selection if narrowing coverage later.

Claims expire after 25 minutes. Claims expire after 25 minutes. Three abandoned attempts cause a hold. A failed model validation retries once before holding. Network errors exit without marking a success. Queue reports are untrusted drafts for operator review. Do not render raw model text in the browser. No automated publication, weights or probabilities.

    select state,count(*) from atlas_intel.worker_queue group by state;
    select c.name,v.title,q.state,q.report from atlas_intel.worker_queue q
    join public.companies c on q.company_id=c.id
    join atlas_intel.document_versions v on v.id=q.version_id
    where q.state in ('review','held') order by q.completed_at desc nulls last limit 20;

Tests use mocked responses. Run python -m unittest test_worker. Check Task Scheduler history and private queue counts after provisioning. If local script policy blocks setup, use your normal approved signing process.
