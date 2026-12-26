# Z2.0ai V9 · Private employer pilot

Prepare a conversation about one example role per employer. The example cannot be reused as a claim about a different vacancy. Company facts, a tentative interpretation and interview advice stay separate. The worker never evaluates an applicant, writes to HydraStack or makes a hiring prediction.

## On the Windows PC

Extract the entire package to a new folder. Open PowerShell there. Use Python 3.10 or newer and start the existing local Ollama app. No pip install, Supabase key or Atlas approval is needed. Keep the previous Atlas folders intact. Use one V9 window at a time.

```powershell
py -3 .\story.py --check
if ($LASTEXITCODE -eq 0) { py -3 .\story.py --smoke }
if ($LASTEXITCODE -eq 0) { py -3 .\story.py --pilot }
```

Check verifies that the three model tags are installed. Smoke tries a fictional employer. Pilot works on the first five eligible employers. Open the private review.html path printed by the pilot and compare it with the source material. Evidence.html in the package is a separate snapshot with no model outputs. Neither page uploads anything. Clicking a source link opens the original external site.

## What to look for

- The Trade Desk. For an account manager, uneven revenue is a reason to ask how the team protects client budgets. It does not establish why the role opened.
- Anduril Industries. A contract ceiling is not revenue or a hiring budget. Do not assume that the selected team works on that contract.
- DoorDash. One recent observation cannot establish a hiring trend. Look for a question specific to the selected account or partnerships role.
- Figma. A title can suggest a useful interview question even when both historical samples are missing. Reject any invented company news.
- Red Bull. Check that the advice distinguishes merchandising from campus marketing and account sales.

Keep a story only when the proposed problem is plausible for that title, the suggestion is actionable, and the interview question could disprove the theory. Verify factual claims independently. The human reader decides if the voice works. A model pass is not a fact check or permission to publish.

If satisfied with the pilot, run the rest in one pass.

```powershell
py -3 .\story.py --run
```

The pilot is reused. At least four of the five must clear model review before scaling. This is a pilot safeguard, not an accuracy estimate. Qwen selects the title and work topic, Gemma suggests a possible explanation, proof to bring and a question, and GPT-OSS checks all three. They run in stages to reduce model switching. Fixed facts and source links come from the packet. News is scoped to the employer and, where required, the named product. Two positive observations seven days apart count ads observed during each Pacific day. They do not count hires. Live listings and daily samples can differ.

## Recovery and privacy

Rerun the same command after a stop. A partial stage may repeat its last unsaved call. Each completed stage is checkpointed in %LOCALAPPDATA%\HydraStackZ9\states. Each batch directory has results.json and review.html. Held cases stay private and are skipped on resume. Do not delete the history or repeat runs to fish for a pass. After a hold, review the issue and change the relevant prompt or evidence before the next trial. Model digest, input or prompt changes start new checkpoints. No estimates of speed or quality are valid until the real PC run.

If a model is missing, check ollama list. On an HTTP or memory error, inspect Ollama locally and retry after resolving it. Do not restart V8 or enable old queues for this workflow. For remote troubleshooting, provide just the summary counts and the error, never keys or private folders.

## Refresh and boundaries

This is a dated, manually started batch. There is no cron, online queue, database client, profile access or publication route. Only the loopback Ollama endpoint is called. No model receives an article body, CV, contact or source URL. Personal fit stays with the existing signed-in experience.

For a new batch, an authorised operator can run export.sql as a read-only query and save the single packet value as employers.json (the JSON object itself, without a result array). The private distribution includes this file. Keep it out of Git. Review notes.json against the approved editorial notes in dist/job-intelligence.mjs when building the next packet. The worker honours the product scope and 120-day limit as of the export date. Run py -3 .\story.py --preview to rebuild Evidence.html. Treat old snapshots as historical. Never publish straight from a local review file.

For development, run python -m unittest -b from this directory. Tests use fictional responses. The live snapshot is unnecessary for unit tests.
