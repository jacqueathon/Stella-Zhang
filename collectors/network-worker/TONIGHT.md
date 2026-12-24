# Jordan's Networking AI backlog

Standing assignment. Jordan controls priorities and timing. Start from the latest reviewed main. No nightly owner prompt, date window or renewal is required.

## Initial batch NET-20261224-02

Check existing results before doing anything. If the V2.2 batch is complete, skip it. If it is in progress, do not launch another copy. If interrupted, inspect the error and remaining work before resuming. The earlier V2.0 offline baseline is separate and already complete.

With Jordan's approval, from the repository root, check each exit code before continuing:

    git rev-parse HEAD
    ollama list
    py -3 -m unittest discover -s collectors/network-operator
    py -3 collectors/network-operator/trial22.py status

Only if paired, tests pass and Jordan approves the live synthetic submissions:

    py -3 collectors/network-operator/trial22.py run

This runs both smoke checks and automatically submits limited reports to Supabase. A second already-installed non-Qwen instruction model can be supplied with --reviewer EXACT_TAG. Otherwise record that independent checks were Python rules only. Do not publish to members. Stop on unconfirmed submissions and inspect before any retry.

## Ongoing development

Jordan may run local experiments without getting a new assignment. Start with:

    py -3 collectors/network-operator/challenge.py
    py -3 collectors/network-operator/trial22.py smoke
    .\collectors\network-worker\Readiness.ps1

The challenge scores labelled controls locally. Readiness runs the earlier three suites and original offline baseline, not the new operator suite. Run that suite separately. Prioritise false approvals, evidence quality and skill relevance. Add unseen examples, compare changes, document findings and move to the next experiment. Use synthetic data and summarise results on GitHub. Never reuse the live claim command as an offline benchmark.

## Opted-in networking requests

Jordan can now check the separate member queue manually. Claude should point him to the private PowerShell steps in JORDAN_INSTRUCTIONS.md on main. Do not capture, view or process the member session in Claude. Never pass member work through trial22.py run, experiments or model training. The synthetic backlog remains separate.
