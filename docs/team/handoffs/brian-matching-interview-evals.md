# MSBA pilot: matching and role preparation

Brian Uong (@Brian-Uong) / brian/matching-interview-evals / base 0ef2a1e0498d28e46ed3adc35c7a04994782317c (PR #218).
Brian Version 14 - Improve job matching and ground interview practice in student evidence. See the pull request for the checkpoint SHA.

## Reproduce

Node 26.13.1. Run from the repository root:

- node --test tests/student-journey.test.mjs
- node --test tests/*.test.mjs
- git diff --check

To reproduce the control, copy only tests/student-journey.test.mjs into a separate checkout at the base. The identical test file scored 6/21 on base and 21/21 after changes. Six baseline failures specifically reflect a new requirement to name the role in the practice question, not incorrect first-place results. The original suite passed 448/448; the expanded suite passed 469/469 with no skips.

## What was evaluated

The real bundled model and mock responses for employer list/detail calls ranked six vacancies for fictional analytics, finance, marketing, software, UX and supply chain students. Explicit titles: 6/6 expected top results on both revisions. Goals without titles: 5/6 to 6/6 after matching UX to the user experience focus. Switching just the target role changed first place and switching back restored it. These are small deterministic fixtures, not production accuracy estimates.

- City and state are evaluated together. Explicit work-mode denials no longer earn the tested preference bonuses. Distinct titles get the first detail checks; spare slots can verify different requisitions for the same title before selecting one. Limits remain 15 detail checks, at most five per employer at that stage.
- The coach uses the selected title and prioritizes skills evidenced in project examples. Common explicit denials are excluded from examples and skill suggestions. Missing skills prompt a learning question. The verb "excel at" no longer counts as Excel evidence.
- A lightweight rendering fixture checks the real coach for both a board result and a collected listing. It does not exercise browser navigation. No external services or customer data were used.

## Remaining pilot check

Walk through My Matches and Explore jobs at desktop and mobile widths with an authorized test account. Change one preference, refresh, verify the selected posting, source and question, then repeat after switching profiles. Include ambiguous project wording and locations: the text rules are bounded heuristics and the title-first shortlist can miss viable jobs. Hosted coverage, current posting availability and real student relevance are unverified.
