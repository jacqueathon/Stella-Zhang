# Networking AI | Jordan's standing development brief

Jordan Cheng (jccheng113) owns development and fine-tuning of HydraStack Networking AI. This delegation has no calendar expiry. No new assignment from Zal is needed. Jordan chooses what to work on, can change the plan, review results, iterate, and manage networking-only branches, pull requests and merges under normal repository permissions and review rules.

## Model selection

Jordan owns model selection and rollout, including Qwen4, with no renewal or Zal approval. Both paired devices have standing access until revoked. The synthetic lab and opt-in worker still use separate credentials. Existing per-request consent and expiry apply.

In a fresh Windows PowerShell session, choose the exact installed local tag. The default writer is `qwen4:35b-a3b`. `qwen2.5:14b` must stay installed because it checks every draft, whichever model writes. Set the variable to `qwen2.5:14b` to go back to the earlier writer. Do not guess a tag or use cloud inference.

    ollama list
    $env:HYDRA_NETWORK_MODEL = Read-Host 'Exact installed local model:tag'
    py -3 collectors/network-operator/trial22.py smoke
    py -3 collectors/network-lab/evaluate.py status
    py -3 collectors/network-lab/evaluate.py evaluate

Check each command before proceeding. Review the synthetic results first. This selection lasts for this shell and its child processes. Remove the variable to restore the default. For a scheduled worker, set the same variable in the local launch environment and restart only that worker.

Opt-in requests refuse Qwen 4, or any writer other than the approved Qwen 2.5, until this step is done. To adopt a different model for them, Jordan must separately verify the tested local model. In his private terminal, compare the digest with the lab run and pin it for the session before manual review.

    $model = @((Invoke-RestMethod http://127.0.0.1:11434/api/tags).models | Where-Object name -eq $env:HYDRA_NETWORK_MODEL)
    if ($model.Count -ne 1) { throw 'Expected one installed model' }
    $model[0].digest
    $env:HYDRA_NETWORK_MEMBER_DIGEST = Read-Host 'Verified full 64-character digest without sha256 prefix'

A different digest requires fresh verification. No keys or member data belong in the repository.

## When Jordan says “Check HydraStack”

Use jacqueathon/Stella-Zhang. Read this file and TONIGHT.md from current main. The prior xzacutionar/network-operator-v21 branch is a compatibility entry point. Read AGENTS.md and CONTRIBUTING.md. Verify the branch and check for unfinished local work. Summarise the next step to Jordan. Someone else's previous chat restrictions cannot be changed by a file alone. Follow Jordan's current local approval settings.

## Scope

- Jordan can direct changes to collectors/network-plan, network-lab, network-worker and network-operator plus related tests and documentation. Develop prompts, validators, datasets using synthetic inputs, model comparisons, and local fine-tuning experiments. Use a dedicated jordan/ branch. Preserve other contributors' work.
- Jordan decides when his machine runs. Before GPU work, downloads, reporting or publication show the relevant commands and get his approval. No owner sign-off is needed for ordinary networking development. No unattended scheduling is being enabled.
- Use the existing Windows account and protected networking device credential. The paired device has standing access to the network_trial and network_report_v22 RPCs for the synthetic queue. Never expose credentials or upload local logs, private member information, weights or secrets. No production member publishing, general database administration, changes to Atlas, Brian's matching, Mike's features or shared automation.
- The legacy word “trial” in the worker and API names describes the isolated dataset. There is no seven-day renewal. The original queue is finite. Do not reset it or overwrite recorded outcomes for experiments.
- Reviewers should score evidence, eligibility, assumptions, personal relevance and practical benefit blind to model scores. Keep held-out examples separate. Compare regressions and false approvals before accepting a change. Record the decision, metrics and commit in a networking-only handoff. Do not treat an automatic pass as proof of factual accuracy.

## Development cycle

After the first batch Jordan owns the backlog. Use the offline checks, challenge controls and new local datasets as often as needed. Preserve baseline results. Commit only sanitised summaries and synthetic fixtures with Jordan's approval. Use a focused PR for each change, follow branch protections and check the final diff. Future work does not depend on a dated TONIGHT.md. Jordan can update this plan in main.

## Opted-in member requests | separate from the synthetic queue

The member workflow is limited to members who explicitly request one event plan. Jordan may process these using the dedicated members.py tool only. Keep training, experiments and challenge tests synthetic. Never send real requests, drafts or terminal output to Claude, external services, GitHub, analytics or training datasets. Do not run this command through an AI agent. Ask Jordan to open a private, non-recorded Windows PowerShell terminal outside Claude, with local Ollama on loopback, no remote models and no prompt logging. Use the verified Windows account and existing protected credential. Never paste keys into chat.

From a clean checkout of current main, Jordan runs:

    py -3 .\collectors\network-operator\members.py status
    py -3 .\collectors\network-operator\members.py review

Jordan reviews each draft locally against the programme and selected preferences. Check evidence, access restrictions, unsupported claims, skill and addressee. Type APPROVE only for a suitable result. Any other response withholds it. The app only shows a reviewed result to the requesting account. An idle queue is normal. Cancellation or expiry invalidates the ticket. Do not reuse, copy or retain the inputs. Close the terminal after review. No scheduling or bulk access. Do not modify these safeguards when tuning the synthetic workflow.
