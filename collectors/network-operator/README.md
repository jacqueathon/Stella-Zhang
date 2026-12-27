# Networking AI V2.2 | Operator-run trial

Only for the limited, synthetic network_pilot trial. The owner installed reporting.sql once. Do not reapply it. Start manually only after Jordan's explicit approval of both local execution and trial submission. No scheduler, member queue, web publication, remote command execution, automatic training or software updates.

Use the code revision in TONIGHT.md. The Windows account must already hold the local DPAPI trial credential. The worker reads the existing public project configuration or fetches the public site config as text and checks the pinned publishable-key digest. It sends the device token only to the two fixed trial RPCs. If the config has rotated or cannot be fetched, stop for owner review.

From the repository root run the new tests and check pairing:

    py -3 -m unittest discover -s collectors/network-operator
    py -3 collectors/network-operator/trial22.py status

After approval run once:

    py -3 collectors/network-operator/trial22.py run

The run checks the two fictional samples before claiming up to 16 tickets. For an installed different-family local reviewer append --reviewer EXACT_TAG to run. Confirm its identity from the installed model list. No downloads. Without it, the generator's own review and separate Python rules apply. Neither is proof of correctness. Every submission is held for human review. At most three generation attempts per claim. A failed claim may return to the queue. Runtime failures stop processing. Leases expire after 12 minutes. Never automatically replay an unconfirmed submission.

After the run, challenge.py tests Qwen's reviewer in isolation on 16 labelled positive controls and 32 mutations. Optionally repeat with --reviewer EXACT_TAG. The cases are templated, not an independent field accuracy estimate. Scores stay local. The database receives only live trial results and per-claim model digest, reviewer mode, timing, tries, assignment and bounded reason codes. No raw rejected drafts or local logs are uploaded.

Owner review in Supabase:

    select personal,outcome,reviewer,count(*),sum(tries),round(avg(elapsed_ms)) mean_ms
    from network_pilot.reports_v22 where assignment='NET-20261224-02'
    group by personal,outcome,reviewer;
    select reason,count(*) from network_pilot.reports_v22 cross join lateral unnest(reasons) reason
    group by reason order by count(*) desc;

Count unique finished drafts in network_pilot.trials using result is not null. A failed claim can also have a finished timestamp. For blind review, have a second person read just the programme, synthetic context and draft before revealing scores. Maintain changes through reviewed GitHub assignments. Compare false approvals, missed cases and individual regressions before adopting changes. Only new authorised assignments can add work when the finite queue empties.

compare.py compares local writing models offline on the 16 public cases: same instructions, seeds and tries, with the current checker and its model judging every draft. It also asks each model to judge 66 labelled drafts and answer four short questions. Run it from an empty folder; it saves compare.html for blind scoring and compare-report.txt. It never changes the daily model. The checker's exam covers qwen2.5:14b only, so a different checking model needs a new unseen exam.

New models run in LM Studio on its loopback address (port 1234), and the current model runs in Ollama. By default compare.py tests google/gemma-4-12b, qwen/qwen3.5-9b and openai/gpt-oss-20b, plus Qwen 2.5 14B in LM Studio when it is downloaded. It loads each model with an 8,192 token context, unloads the previous one first, and tries reasoning off, then low, then the model's default until the model returns usable JSON. LM Studio times include reading the prompt, so its tokens a second look lower than Ollama's. The daily run does not use LM Studio.

gguf_check.py inspects a downloaded GGUF model without loading it: header, chat template, bytes hidden after the model data, and SHA-256. Run it before giving Ollama any model that is not from its own library.
