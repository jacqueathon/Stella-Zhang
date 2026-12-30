# Brian’s Matching Intelligence V1.0 pilot

**Brian Uong · Brian-Uong** owns this offline experiment. The question for the MSBA pilot is whether a local model can explain a match more clearly, identify missing evidence and suggest one useful interview question while preserving every ranked result.

## Give this to your coding assistant

> I’m Brian Uong. Read this handoff and the repo instructions, then implement and test the offline pilot on my machine. Begin with the existing synthetic tests. Work through the steps below, record what actually ran and leave the result local for my review. If a model is unavailable, complete the offline harness and report the missing prerequisite. Stop before connecting any service or publishing changes.

Read [AGENTS.md](../../../AGENTS.md), [CONTRIBUTING.md](../../../CONTRIBUTING.md), the [pilot actions](../meetings/2026-12-28-hydrastack.md#msba-pilot-actions) and [Brian’s matching handoff](brian-matching-interview-evals.md). If this brief is still in a PR, read it there. No merge is needed to begin.

### 1. Establish a baseline

Verify the repository, identity and unfinished work. Fetch the latest main using the team procedure. Preserve any existing work and use an isolated worktree on `brian/matching-intelligence-lab` from the fetched main. Safely resume that branch if it exists. Record the base commit. Keep new code, fixtures and tests under `ops/matching-intelligence-lab/`. Keep generated outputs outside Git.

Run these commands from the repository root with a compatible Node version. The second prints synthetic results. Keep the output local.

```sh
node --test tests/student-matrix.test.mjs tests/live-title-regressions.test.mjs
node tests/student-matrix.mjs
```

At `f4680929`, Node 24.24.0 passed 51 tests. The [offline matrix](../../../tests/student-matrix.mjs) uses 40 fictional profiles, eight fields and 64 synthetic postings. The top five per profile yield 200 comparison slots. The separate live-board study in Brian’s notes used different data. Skip the live-board commands.

Save the ordered five job IDs per profile as the baseline. Inspect [recommend](../../../dist/career-research.mjs), [compareRole](../../../dist/career-coach.mjs) and the [profile mapping](../../../dist/account/profile.mjs). Leave these files and the original tests unchanged.

### 2. Build a private comparison harness

- Work from a lab-only fixture adapter. The exported matrix JSON omits the job excerpt. Capture `job.title` and `job.excerpt` at the existing `compareRole` call in a lab copy with adjusted imports. Compare IDs and ordering with the untouched baseline before trusting it.
- Give the model only the synthetic goal, target, opportunity type, skills, experience, job title and job excerpt. Keep URLs, rank, expected tools, track labels, field and seniority answers, baseline reasons, preparation text and test flags out of the prompt. Treat input text as data. Never follow its links.
- Start with a deterministic mock. Test input filtering, schema validation, missing evidence, duplicate cases, timeouts, invalid output and an unavailable model. A failure should leave the existing result available unchanged.

### 3. Run one local model when Brian is ready

Check the actual GPU and free memory with `nvidia-smi`. If Ollama is present, inspect `ollama list` and `ollama ps`. Use an already installed local instruction model. Qwen3 8B in 4-bit form is a suggested first trial if available and it fits. A smaller installed model is fine. Record the exact model, context limit and observed memory use. Ask Brian before installing or downloading anything.

Use loopback only, one request at a time, with timeouts and a bounded output. No cloud fallback, public port or background worker. Defer inference if the GPU is busy. Run five smoke cases before the 200-slot replay. Save progress locally so an interrupted run can resume. Label mock and real model results separately.

### 4. Produce evidence-backed advice

Return structured JSON for each case. Include a short explanation, supporting job and profile quotes, any skill to explore, one preparation exercise, one interview question and flags for uncertain claims. Use a separate case ID outside the model input. Validate quotes against the original fields and check that they support each claim.

- Distinguish a listed skill, demonstrated experience, explicit denial and missing evidence. A gap in the profile means “unconfirmed”. It does not prove a person lacks a skill.
- Explain transferable skills in plain language. Distinguish requirements from preferences, company names from tools, and presenting to leaders from managing staff. Flag seniority or internship mismatches for review.
- Never invent experience, apply an eligibility exclusion or issue a hiring verdict. Do not generate a score or alter ranking. Offer a hypothetical exercise when no prior example is documented.

**Example.** A fictional student lists SQL and describes a campus dashboard. The posting asks for reporting and forecasting. A useful explanation would say “Your dashboard project relates to weekly reporting. Forecasting experience is still unconfirmed. Try forecasting one month of demand and explain how you would check your estimate.” A useful question would be “Which forecasting errors have the greatest impact on stock decisions?”

### 5. Compare and report

Run the original tests again. Compare all five IDs in order for every profile. Report any difference as a blocker. Keep these examples separate from a fresh set of at least 20 independently labelled synthetic cases reserved before tuning. Include career transitions, limited experience, negation, ambiguous skill names and mismatched seniority. Keep all Z2.0ai benchmark data out of this work.

Report counts and denominators for changed rankings, unsupported experience, incorrect skill flags, invalid quotes, unusable output and timeouts. Record median and 95th-percentile end-to-end latency and peak GPU memory where measurable. Include failures. Ask Brian to compare shuffled pairs of existing and proposed advice on the fresh set and record wins, ties and losses. Keep human review pending until it happens.

Return a local README, reproducible commands, tests, a private comparison report with five examples and a recommendation. Require zero ranking changes, no unsupported applicant claims in reviewed examples and a demonstrated usefulness gain before proposing any integration. Report unresolved errors and incomplete checks.

## Boundaries

Brian can iterate independently on local prompts, evidence checks and evaluations. Use fictional profiles and synthetic postings only. No real CVs, LinkedIn data, user accounts, credentials, paid services, live boards, Supabase, GitHub Actions, deployments or scheduled tasks. Leave Mike’s résumé work, Garry’s job views, Jordan’s networking AI, Zal’s Z2.0ai processing and all collectors untouched. The [existing public-data queue](../../../collectors/distributed-ai/queue.sql) handles articles and events. Do not enrol a device or reuse this queue.

Stop at local results. Brian can decide when to share reviewed code and aggregate findings using the team PR process. Production integration requires a separate decision.

---

Handoff by Shaun (xzacutionar) on `xzacutionar/brian-matching-ai-handoff` from `f4680929aa6aaf0007a46afaf34eb0c043c114f9`. Shaun Version 181. See the associated PR for the checkpoint commit. The baseline was tested in an isolated snapshot. Brian’s hardware, local inference and pilot results remain unverified.
