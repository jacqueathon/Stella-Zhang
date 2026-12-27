# Task handoff: Qwen 4 as the networking writer

- Contributor: Jordan Cheng
- Task branch: jordan/qwen4-writer (includes jordan/networking-weak-spots and jordan/lm-studio-comparison)
- Checkpoint label: Jordan Version 25 - Write networking drafts with Qwen 4

## Why
In a blind comparison on 27 December 2026, a modified Qwen 4 35B passed 15 of 16 cases against 13 for qwen2.5:14b and was picked 12 to 8. On the 16 items where both had an answer it was 9 to 7. Jordan chose to move to Qwen 4. This branch uses the official `qwen4:35b-a3b`, not the modified copy, which an independent test found much easier to steer with instructions hidden in text. The official version has not been measured on these cases yet.

## What changes
- The development lab, daily worker and practice run write with `qwen4:35b-a3b`, with thinking off.
- `qwen2.5:14b` still does all checking. Its exam covers that model only, so both models must stay installed.
- The live tools (`trial22.py`, `members.py`) still write with `qwen2.5:14b`.
- `collectors/network-lab/writer-qwen4.sql` lets the development database accept runs from the official tag. **Not applied yet.**

## Validation
- Python: network-operator 58, network-plan 12, network-lab 9, network-worker 14 tests pass.
- SQL: checked in PGlite on the current function. Both writers are accepted, other names are refused, and a second application stops without changing anything.
- Not checked: speed and quality on the PC, where the two models take turns on the graphics card.

## Order for release
1. Practice run on the PC, then Jordan scores the accepted drafts.
2. Apply the SQL to networking-ai-dev, merge, and update the daily run in the same sitting. The old daily run keeps working after the SQL.
