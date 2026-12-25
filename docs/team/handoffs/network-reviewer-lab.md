# Jordan Version 3 | Offline reviewer comparison

Branch jordan/network-reviewer-lab, stacked on jordan/network-topic-phrases. Adds reviewer_lab.py, reviewer_cases.py and tests. The live reviewer, rules, generator and member workflow are unchanged.

Why: in the V2.2 challenge on 24 December 2026 Qwen's reviewer approved 19 of 32 deliberately wrong drafts. On the 65 new cases here (16 sound, 49 wrong) the fixed rules alone approve 24 wrong drafts: every invented topic, invented follow-up and assumed history.

Run offline with local Ollama: py -3 collectors/network-operator/reviewer_lab.py

It compares the current reviewer, the blind prompt, a checklist and a quote-the-programme method. Four programmes are held out; do not tune prompts on them. Cases are hand-written on eight programmes, so treat scores as a comparison, not field accuracy. Adopt a reviewer only in a separate reviewed change. No member data, uploads or live calls.

## First results | 24 December 2026, qwen2.5:14b 7cdf5a0187d5

Together with the fixed rules, on 49 wrong and 16 sound drafts:

| Reviewer | Wrong approved | Sound rejected |
|---|---|---|
| Current | 16 | 1 |
| Blind | 3 | 9 |
| Checklist | 2 | 9 |
| Quotes | 0 | 16 |

Every error the current reviewer still missed was in a personal draft. The checklist rejected all 8 sound shared drafts but only 1 of 8 sound personal drafts. Current for shared plus checklist for personal gives 2 wrong approved and 2 sound rejected on the same data. That choice was made after seeing these results, held-out programmes included, so it needs the fresh check:

    py -3 collectors/network-operator/reviewer_lab.py --fresh
