# Qwen 4 as the default networking writer

- Contributor: Jordan Cheng
- Task branch: `jordan/qwen4-default`, based on `origin/main` at `ab09d99`
- Checkpoint: Jordan Version 29 - Make Qwen 4 the default networking writer
- Replaces the unmerged `jordan/qwen4-writer`, which conflicts with the model selection in #189

## Changes

- Networking drafts are written by `qwen4:35b-a3b` unless `HYDRA_NETWORK_MODEL` says otherwise, with thinking off.
- `qwen2.5:14b` still checks every draft. It is the only model whose checking passed the exam. Before this change, choosing another writer also made that model check its own work.
- Opt-in member requests refuse Qwen 4 until Jordan pins its digest. They also need the approved checker build.

## Not changed

- No database change. `networking-ai-dev` already accepts any local model tag, and past runs keep the model that wrote them.
- Atlas and the job story pipeline stay on Qwen 2.5. Zal is testing Qwen 4 there after the current descriptions are processed.

## Remaining

- The official `qwen4:35b-a3b` has not been run. Test it, or another standard model, before approving drafts for students.
- The scheduled worker on the PC still uses its older copy.
- The two models may take turns on a 16 GB graphics card, so runs will be slower than before.
- To go back, set `HYDRA_NETWORK_MODEL` to `qwen2.5:14b`.

## Practice run, 28 December 2026

Jordan ran `qwen4-abliterated:q4` (806543eb3983) as the writer with `qwen2.5:14b` (7cdf5a0187d5) as the checker. It accepted 16 of 16 drafts, 11 on the first try, in 3.8 minutes. An AI-assisted read of all 16 against the programmes found no invented facts, people or sessions. Several drafts were circular or repeated the same "which obstacle matters most" question, so wording still needs work. Synthetic cases only.
