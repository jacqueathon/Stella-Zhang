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

## Fresh check | 24 December 2026 | FAILED

Current for shared plus checklist for personal: 0 of 36 wrong approved, 11 of 24 sound rejected (limit 3). Shared drafts were perfect, 0 of 12 wrong approved and 0 of 12 sound rejected. 11 of 12 sound personal drafts were rejected, mostly because the model listed programme topics as unsupported.

New candidates let Python decide what the programme contains and check names: `filtered` (same model call, false claims dropped), `suspects` (model judges only unfamiliar words) and `double` (both). Replaying the 11 rejected drafts through `filtered` accepts all 11. The effect on wrong drafts needs a live run.

    py -3 collectors/network-operator/reviewer_lab.py --develop

Stage 1 chooses on used cases, with one wrong approval costing three rejected sound drafts. Stage 2 confirms the choice once on six unused programmes. Limits set in advance: at most 2 of 42 wrong approved and 3 of 24 sound rejected.

## Two-stage check | 25 December 2026 | FAILED on sound drafts

`filtered` was chosen (5 of 56 wrong approved, 0 of 20 sound rejected in stage 1). Confirmation: 2 of 42 wrong approved (limit 2), 6 of 24 sound rejected (limit 3).

- 3 sound personal drafts: the model returned the field names "prep" and "follow" as unsupported topics.
- 3 sound shared drafts: the current reviewer marked them false with no unlisted topic present.
- 2 wrong approvals: "I manage a school kitchen" and "I chair a volunteer board" in the intro.
- Stage 1 also missed 5 invented follow-ups the model did not list.

# Jordan Version 6 | Layered reviewer

Branch jordan/network-reviewer-v2. Adds `layered` to the offline lab only. Python rejects two or more unlisted subject words in a field, first-person claims beyond an interest, and unknown names. It accepts shared drafts with no unlisted subject word. The model judges the rest. final_cases.py was written before scoring and has not been scored.

    py -3 collectors/network-operator/reviewer_lab.py --final

Limits set in advance: at most 2 of 48 wrong approved and 3 of 24 sound rejected. The final exam is skipped if practice on 191 used cases exceeds 5% wrong approved or 12.5% sound rejected.

Limit: word matching cannot see a false claim made only from programme words, such as swapped sessions. Human approval stays required. The live tools are unchanged.

## Final exam | 25 December 2026 | PASSED

qwen2.5:14b 7cdf5a0187d5, layered plus fixed rules. Practice on 191 used cases: 0 of 127 wrong approved, 1 of 64 sound rejected. Final exam: 1 of 48 wrong approved (limit 2), 2 of 24 sound rejected (limit 3). final_cases.py is now used; write new cases after further tuning.

# Jordan Version 8 | Checker in the drafting tools

reviewer.py holds the checker. trial22.screen runs the fixed rules, then the checker, and is used by trial22.make (synthetic batch and members.py) and by network-lab evaluate (nightly worker). Retry messages now name the offending words. The nightly control prompt now includes trial22.BASE so it measures the same prompt as the live tool. Earlier lab scores are not comparable.

Changed after the exam: three-letter subject words are now seen ("tax law" was the wrong approval), a few everyday words were added, and "I enjoy" counts as an interest. Replaying the word checks on all 263 used cases rejects no sound draft. These edits have not had their own unseen exam.

members.py: every member draft now also passes this checker before Jordan sees it. Human approval, consent, leases and database rules are unchanged. No schema change, live run, pairing or schedule.

Next: py -3 collectors/network-operator/practice.py runs the 16 public cases offline for human scoring.

## First practice run | 25 December 2026 | 4 of 16 accepted, 0 of 8 personal

The writer was told to write "attendees" in every note while the rules required "you" in personal notes. It was never told to use the skill word or how to open the follow-up. Failed tries: evidence 14, skill 11, topic 9, follow 2, restriction 2.

# Jordan Version 9 | Writer instructions match the rules

nightly.generate now gives separate personal instructions, lists exact evidence phrases, and restores the programme's own wording when only case, quotes or dashes differ. This changes the prompt for every networking tool.

Rule changes, checked on all 263 used cases with no known wrong draft newly accepted by the word checks: singular and plural match for evidence and session topics, "healthcare" matches "health care", more everyday words, and the literal skill word is not required when a member chose "general". Before this, every general-skill draft needed the word "general" in its question.

## Second practice run | 25 December 2026 | 11 of 16 accepted, 3 of 8 personal

Shared drafts passed 8 of 8. Remaining personal failures: missing JSON fields, several evidence phrases joined together, retries that did not name the banned word, and a ticketed workshop.

# Jordan Version 10 | Enforced draft format

nightly.generate sends Ollama a JSON schema, so every field is present and evidence must be one listed programme phrase, written before the question. For a speaker with a named topic, only matching phrases are offered. Ticketed workshops are no longer offered as evidence. Retry messages name the exact word or phrase to change. The checker is unchanged apart from four everyday words.

## Third practice run and human scores | 26 December 2026

11 of 16 accepted: shared 5 of 8, personal 6 of 8. Jordan scored the 11 accepted drafts and approved 8: personal 4 of 6, shared 4 of 5. He rejected Health Care Forecast personal and FutureCon personal as regurgitation of the session title or topics, and ACG shared because the question was not specific enough.

# Jordan Version 12 | Learn from the scores

- New rule: a personal draft may not repeat a two-word phrase in more than three fields. Both regurgitated drafts used one in four fields. None of the four he approved did. It rejects 2 of the 44 sound personal lab cases.
- New rule: a draft may not say the event covered or discussed the member's skill when the programme never names it. This also rejects one draft Jordan approved (Workshop 4 personal), because the marketing content was assumed.
- The writer is asked for a specific choice, example or obstacle, and for varied topics.
- The older model reviewer now runs only for a shared draft with one unfamiliar word. That is the design that passed the exam. It had also been running inside nightly.generate, where it caused 10 of 19 failed tries in the third run.
- In nightly lab results, four true marks now mean accepted by the rules and checker.

These rules were built from 11 scored drafts and have not had their own unseen exam.

## Fourth practice run | 26 December 2026 | 10 of 16 accepted, 3 of 8 personal

Asking the model not to repeat itself did not work: 9 of 21 failed tries were repetition. Two accepted personal drafts also implied unlisted marketing content ("the panel address marketing strategies", "during the marketing sessions").

# Jordan Version 13 | Planned topics

nightly.plan gives the question and note one programme topic, preparation another and the follow-up a third where the programme has one. Later attempts move to other topics with slightly more variety. The coverage rule now catches both phrasings above. No other rule changed.

# Jordan Version 18 | Weak drafts from the first two daily runs

Source: the 64 development results from 25 and 26 December 2026.

- Checker: a draft may not treat the reader as an employer, exhibitor or host ("your employer table", "attract more students", "promote employer tables").
- Checker: a question may not be one that fits any event ("How can I effectively use, navigate or engage with") or only ask what will be shared, covered or addressed.
- Writer: told the reader is a visitor, to prefer Which or What questions, and to ask what matters to people interested in an unlisted skill.
- Writer: "trends" becomes "examples", and "patient care" becomes "health care" when the programme lists health care. Other unlisted phrases are named in the last line of the prompt. The fixed rule is unchanged and still rejects anything left.
- "Obstacle" is now an everyday word. The writer was asked for one and the checker rejected it.

Replayed on real drafts, the new checks reject 19 of the 45 that passed, and none of the 88 sound labelled examples. The labelled sets have all been used before, so this is not an unseen exam. The six drafts withheld for "trends" or "patient care" would still fail on other wording, so those cases need the writer to improve too.

The effect on Qwen's writing has not been measured yet. Pass rates may fall at first and are not comparable with earlier runs.

## Fifth practice run | 26 December 2026 | 9 of 16 accepted, 5 of 8 personal

No draft failed the host or vague checks and none used "trends". 19 of 29 failed tries were for subjects the programme does not list, often ordinary words such as when, face and participants.

# Jordan Version 19 | Stop rejecting ordinary words

- More everyday words, chosen from this run. "job" now matches "jobs" and "businesses" matches "business".
- "Time" no longer counts as shared evidence. "Social time" had matched "for the first time".
- When a question misses the speaker's session, the retry names that session.

Python checks only, counting every borderline shared draft as rejected: labelled wrong drafts caught are unchanged (149 of 175) and sound drafts rejected fall from 10 to 9 of 88. In the replay, 11 of the 16 cases have at least one acceptable try, up from 7. This is not a new model run.

## Sixth practice run and human scores | 26 December 2026

12 of 16 accepted: shared 5 of 8, personal 7 of 8. Jordan scored the 12 accepted drafts and approved 8: shared 4 of 5, personal 4 of 7. He called FutureCon shared, Workshop 5 personal and CDI2 personal vague. He rejected the career fair personal draft: job fairs are competitive, so advice must target specific industries or companies and prior research.

# Jordan Version 20 | Targeted advice for career fairs

- At a careers, jobs, internship or recruiting fair, the writer advises choosing two or three employers in one industry, researching them first, and asking one employer about its internships or jobs. The checker rejects fair advice that does not.
- Ordinary recruiting words are allowed at those fairs only.
- Questions about what attendees can share, or what presenters did, are rejected as vague.

Two older career fair drafts labelled sound (reviewer_cases) are now rejected on purpose. He approved one generic shared fair draft in this run, which the new rule would also reject. No rule covers the Workshop 5 question he called vague, because it reads much like ones he approved. The model has not been run with these changes yet.

## Seventh practice run | 27 December 2026 | Version 20 | 12 of 16 accepted, shared 6 of 8, personal 6 of 8

Both career fair drafts advise choosing two or three employers in one industry and researching them first. FutureCon shared recovered from the vague rule on its second try, and CDI2 personal is withheld. One vague question passed: "What specific AI tools will be showcased".

# Jordan Version 21 | Close a gap in the vague rule

"Showcased", "featured", "demonstrated" and "introduced" now count like "shared" and "covered". Known limit: both fair questions reuse the writer's first example almost word for word.
