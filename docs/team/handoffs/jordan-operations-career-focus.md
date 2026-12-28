# Operations & supply chain career focus

- Contributor: Jordan Cheng
- Task branch: `jordan/operations-career-focus`, based on `origin/main` at `8fcde2e`
- Checkpoint: Jordan Version 26 - Add Operations & supply chain to the demo career focus

## Changes

- The demo Profile tab offers **Operations & supply chain** alongside the three existing career focuses. Signed-in accounts already listed it in `dist/account/profile.mjs`, so the label matches and no migration is needed.
- `rankJobs` adds the usual focus boost when a job title or tag mentions operations, supply chain, logistics, procurement or process work.

## Notes

- The archived sample has no dedicated supply chain role. TTM's Finance Process Automation role is the only one that receives the boost.
- Validation results are in the pull request.
