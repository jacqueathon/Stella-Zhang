# Current pairing

Jordan’s lab access is enabled until revoked. See [model selection](../network-worker/JORDAN_INSTRUCTIONS.md#model-selection). The initial setup below is historical and must not be repeated on the paired device. The model tag update in model-tags.sql is already applied.

# Networking AI evaluation lab

Only for networking-ai-dev (tntnzmocmlvrbyhvltiz). The database has been upgraded. Do not run fixture.sql or development.sql on a shared project. This code has no release action. The lab uses the same local Qwen model for writing and model review. Treat that score as a filter. Human judgement is separate.

## Jordan | Before any activation

Use a clean checkout of this branch. Keep Ollama on loopback. From the repository root in Windows PowerShell:

    py -3 -m unittest discover -s .\collectors\network-plan
    py -3 -m unittest discover -s .\collectors\network-lab
    py -3 .\collectors\network-plan\nightly.py --smoke

Send Zal both fictional drafts and the Windows test summaries. If the checks pass, generate a **separate lab fingerprint** with the following local command.

    py -3 .\collectors\network-lab\evaluate.py fingerprint

Send only the public development fingerprint. It cannot authorise the original production pilot. Never copy or upload dev-only.bin or jordan.bin. Never use the original worker's key. No scheduling or access before separate owner approval. The existing production device stays off.

## After approval

In the development project only, copy the publishable key from API Keys into %LOCALAPPDATA%\HydraStack\NetworkLab\dev-publishable.txt as one line of plain UTF-8. Create that file outside Git. Never use a secret or service key. The fingerprint command creates the directory. From the repo root:

    py -3 .\collectors\network-lab\evaluate.py status
    py -3 .\collectors\network-lab\evaluate.py evaluate

Check for 16 assignments per run and inspect reason codes in network_lab.results. Each UTC day, model digest and code version has one control and at most one adaptive challenger under unchanged inputs. Interrupted submissions resume by skipping committed rows on same-day retry. Missing cases from earlier runs remain visible. Do not re-run a completed batch to replace failures. A runtime failure stops that batch and the scorecard records it. If a control fails, diagnose it before the next evaluation.

When the manual evaluation succeeds and scheduling has been approved, run:

    .\collectors\network-lab\ScheduleLab.ps1

The new task runs daily at 02:00 local time while signed in and awake, separate from the 23:00 pilot. It requires local Ollama and network access. No wake-up, no elevation and no change to existing tasks. Two-hour work budget, no overlapping lab jobs, 135-minute scheduler limit. Remove only this task with ScheduleLab.ps1 -Remove. Daily summaries go to %LOCALAPPDATA%\HydraStack\NetworkLab\YYYYMMDD.json.

## Scoring and optimisation

Each run freezes the 16 assigned inputs. Missing, failed, rejected and withheld cases all count against the pass rate. Store the final outcome and attempt count per case. Discard malformed raw text. Store a safe structured draft when possible. Model verdicts include four flags. Rules and runtime errors are separate sources. The model and prompt versions include content identifiers.

The challenger targets weak grounding when rules withhold more drafts, audience fit when model rejections dominate, and otherwise rotates prompt variants. Only complete runs with identical model and dataset qualify for comparison. Daily JSON recommends a better candidate for human review or keeps the control. History shows the previous comparable run's change in pass count. No model training, automatic prompt promotion, production sync or publication. With only 16 cases, inspect individual regressions before adopting a prompt.

Read-only Claude queries:

    select * from network_lab.history order by started desc;
    select run_id,judge,outcome,reason,count(*) from network_lab.results
      group by 1,2,3,4 order by 1,2,3;

Human review in the development SQL editor only. Inspect the draft against its input before looking at model marks. Judge grounding, benefit, audience fit and unsupported claims. A human pass requires all four. The reviewer label is self-reported, especially important with a shared dashboard login. The device cannot insert human reviews.

    select a.run_id,a.case_id,a.event,a.context,t.draft
    from network_lab.assignments a join network_lab.results t using(run_id,case_id)
    left join network_lab.human_reviews h using(run_id,case_id)
    where h.case_id is null and t.draft is not null order by a.run_id,a.case_id;

    insert into network_lab.human_reviews(run_id,case_id,reviewer,accepted,notes)
    values ('<run>','<case>','<reviewer>',false,'<reason for rejection>');

Use true for acceptance. One human verdict per case. The combined rate counts only double passes divided by all 16. Unreviewed and absent results are never automatic human approvals.

## Owner controls

Keep the development device off pending both readiness checks and explicit approval. Pair only a confirmed lab fingerprint in the development project. Never reuse the pilot fingerprint. A separate credential is protected locally by Windows DPAPI. The public RPC allows at most six new runs per rolling day with immutable case submissions. The development key alone cannot access any cases.

    update network_lab.uploader set fingerprint='<verified development fingerprint>',
      enabled=true,expires='infinity'::timestamptz
    where singleton and not enabled and fingerprint is null;

Revoke with the following development-only statement.

    update network_lab.uploader set enabled=false,fingerprint=null,expires=null where singleton;

For offline database tests use node check.mjs with @electric-sql/pglite available outside the application. The fixture is a snapshot of public programme data and synthetic preferences. No credentials or external database required.
