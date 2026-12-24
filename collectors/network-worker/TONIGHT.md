# Jordan's assignment | 24 December 2026

- ID: NET-20261224-02
- Window: 24 December 2026 through noon 25 December 2026 Pacific time. Otherwise HOLD.
- Action: TRIAL22
- Repository: jacqueathon/Stella-Zhang
- Code branch: xzacutionar/network-report-v22
- Code SHA: bfa3fa69f51fc3e28dec3591a7f0c95bd714f57b
- Replaces NET-20261224-01. The 16/16 offline baseline is complete. Do not repeat it.

Read JORDAN_INSTRUCTIONS.md at this same instructions commit. Jordan must explicitly authorise the change from local-only mode to limited synthetic trial reporting. No approval means HOLD. Use a clean isolated checkout of the pinned code, not the operator branch. Show the exact proposed commands and obtain Jordan's approval. No downloads of new models, pairing, scheduling or background jobs.

From the pinned repository root, run each step only if the preceding step succeeded:

```powershell
git rev-parse HEAD
ollama list
py -3 -m unittest discover -s collectors/network-operator
py -3 collectors/network-operator/trial22.py status
py -3 collectors/network-operator/trial22.py run
py -3 collectors/network-operator/challenge.py
```

Verify SHA, eight new tests and paired status before run. The run command includes two smoke checks and automatically submits limited synthetic trial drafts and diagnostic counts to the owner-authorised Supabase trial only. Use the existing Windows account. If an installed non-Qwen instruction model is available and Jordan agrees, append --reviewer with its exact tag to run for an extra review. Otherwise disclose rules-only independent checking. Do not install anything.

One invocation only. Stop on a nonzero exit, mismatch, already attempted assignment, expired access, error or unclear response. Do not use the legacy worker or silently retry. A failed claim may already have been recorded. Do not send raw credentials or logs to anyone.

Report confirmed submissions, rejects, missing work and any issues to Jordan. Challenge tests reviewer behaviour locally on 48 controls. After seeing errors, propose one narrow improvement for the next GitHub assignment. Never edit the worker or weaken checks. Do not claim that model weights were trained. The owner can retrieve trial metrics directly from Supabase.
