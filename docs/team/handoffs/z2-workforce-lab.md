# Shaun Version 122 - Private workforce sentiment lab

xzacutionar/z2-workforce-lab from 797ea1dbf2b5f8d01455787df2f1ab4c7ccf6feb. Commit identified in PR. No runtime install, scheduled job, public endpoint, frontend, model update, worker integration or publication. The isolated owner-only schema was applied once. Do not reapply.

## Verification

From ops/z9/workforce run python -B -m unittest. These synthetic checks need no keys, network, GPU or PRAW dependency. 10 tests passed. A separate 950-item synthetic pass matched the private panel of 95 names. Scores used test doubles. No model accuracy claim. Exercised full and empty panel replacement in a rolled-back database transaction. Verify with select state,count(*) from z2_workforce.coverage group by state.

## Boundaries

The collector only accepts a synthetic client. No live credentials or Reddit content. Do not unlock on the basis of a submitted request. Written rights must cover commercial use, local inference, outputs, deletion and retention. Review the applicable agreement, privacy controls, logs and deletion reconciliation before activating anything. Do not import existing discovery links. No usernames, raw comments, post ids, URLs, free-text outputs or model training in the stored panel.

An approved future adapter would read only permitted communities via read-only OAuth, using five search hits per name and at most 50 returned replies per hit. This cannot measure all Reddit mentions. A reply needs its own explicit employer reference. Multiple matches are withheld. Short and ambiguous names require employment phrasing. Avoid expanding to partial aliases without review. Input screening is limited and cannot guarantee removal of all personal details. Verify model compatibility and disable prompt logging before any authorised use.

Qwen checks whether the statement describes first-hand employment. Gemma selects one primary topic and polarity. GPT-OSS checks the evidence. No identity verification. Duplicate text counts once and contradictory labels within the same thread and topic count as mixed. Counts describe sampled discussions, not independent employees, company satisfaction, workforce trends or hiring causes. Require at least ten distinct qualifying threads per topic in 90 days. Never use this output to evaluate candidates.

Recompute from a complete permitted snapshot after removals. The owner-only replace_counts function replaces all 95 rows of topic arrays atomically. Empty arrays retract prior results. Never pass raw input. No automatic persistence or refresh. The view hides stale counts after 24 hours. Hiding is not deletion. Prior to enabling storage, implement the agreed physical purge and removal schedule including derived data, backups and failure recovery. Keep human review private. Do not connect to V9.3 comparison, existing matching, networking or publication.
