# Shaun Version 80 | Independent collector checks and input planning

Branch xzacutionar/collector-guard based on ab71497 after Jordan #113. Checkpoint SHA in PR. No changes to the application, existing collectors or workers. The two additive migrations are already installed on HydraStack. Do not replay them. Run collectors/guard/test.sql as owner to test inside rollback.

## Operations

Supabase runs hs_guard.sweep() at minute 53 each hour. It indexes at most 500 unseen versions, records changed watch states and appends a health summary. Uses an advisory lock, a 1 second lock timeout and a 15 second statement timeout. The initial backfill used bounded inserts and a manual sweep. Verify timed execution after the next scheduled tick.

    select checked,summary from hs_guard.health order by checked desc limit 6;
    select phase,count(*) from hs_guard.watch group by 1;
    select outcome,count(*),max(retry_at) from hs_guard.probes group by 1;
    select action,count(*) from hs_guard.job_delta group by 1;
    select action,count(*) from hs_guard.article_delta group by 1;
    select status,start_time,end_time from cron.job_run_details where jobid in
      (select jobid from cron.job where jobname='hs-collector-guard-v1') order by start_time desc limit 5;

After merge the new independent GitHub workflow runs at 01:08 UTC and every four hours thereafter. Its own concurrency group uses the existing protected hydrastack-collector environment and existing Supabase secrets. The service credential is privileged. Keep it confined to this step on reviewed main. Only the guard RPC receives these headers. The workflow has no write permission to the repository. Manual dispatch defaults to a live public-board check without storing observations. Do not repeatedly dispatch. Warnings appear in Actions; severe conditions fail this workflow for normal GitHub failure notifications. No messages or external notification services configured. An outage of Actions itself needs separate monitoring.

Monitor after 9 hours without observation. Require three recent successful reconciled scans covering 6+ hours, no major source collapse, then two independent complete-board absences spaced 4+ hours in 48 hours. Even then likely_closed is advisory only. Absence on a board does not prove a job closed. A fresh observation clears the watch and logs reobserved. Jobs without suitable provider IDs or evidence stay unconfirmed. Zero selected jobs may create no run in the original collector. A source gap is not a failure diagnosis. Rotate at most 16 boards per run. Back off on failures or rate limits, never retry Workday outside its existing schedule. Probes recheck availability, never import jobs or re-enable a disabled registry entry.

The private views plan incremental work. No duplicate job text is stored. Each fingerprint covers title, location and whitespace-normalised description per job. Equivalent revisions are held for review. Changed fields use the existing extracted facts, never infer that other wording is unimportant. The planner excludes current queue refs and requires a fresh source for processing. Article review uses existing employer-scoped digests. These views are not authority to claim work, approve drafts or publish. Active Turbo snapshots and Jordan's pilot are never refreshed or interrupted. Revalidate before any future opt-in worker integration. Storage monitoring adds small reference and diagnostic records. No purge, history compression or automatic reclamation. Review growth before scaling.

Pause the new workflow only via HS_GUARD_PAUSED=true. To pause the hourly job as DB owner, use select cron.alter_job(jobid,active=>false) from cron.job where jobname='hs-collector-guard-v1'; restore with true. Leave history intact.

Validation: node --test collectors/guard/verify.test.mjs (6 passed), node --check collectors/guard/verify.mjs, workflow YAML parse, SQL rollback tests and authenticated privilege checks, live initial sweep and index reconciliation. No external probe, hosted workflow run, production website release or worker invocation during implementation.
