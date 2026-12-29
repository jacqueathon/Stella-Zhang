# MSBA pilot: matching and role preparation

Brian Uong (@Brian-Uong) / brian/matching-interview-evals / base 0ef2a1e0498d28e46ed3adc35c7a04994782317c (PR #218).
Brian Version 14 - Improve job matching and ground interview practice in student evidence. See the pull request for the checkpoint SHA.

## Round 2: top five and interview practice

Brian Version 15 - Prioritize relevant student matches and practice job-specific skills. Comparison point: PR #220 at 092fd5f75700b3cd698195b65e3f6176f553820a (Version 14).

40 fictional profiles use the same 64 synthetic listings across eight mocked boards. Each of analytics, finance, marketing, software, UX, operations, accounting and cybersecurity has five profiles: primary title, alternate title, internship, no title and multiple targets. The fixture varies location, work arrangement, graduation, skills and project evidence. The matcher never sees the scoring labels. A field hit means the job belongs to the student's predefined track; a skill hit means the question mentions a listed task skill after removing the job title.

| Check | Version 14 | Version 15 |
| --- | ---: | ---: |
| Slots filled | 198/200 | 200/200 |
| First job in field | 39/40 | 40/40 |
| In-field jobs returned | 141/198 | 200/200 |
| Students with five in-field jobs | 17/40 | 40/40 |
| Exact target in top five, where provided | 31/32 | 32/32 |
| Exact target first, where provided | 18/32 | 24/32 |
| Requested internship first | 8/8 | 8/8 |
| Senior titles in the sample | 11 | 0 |
| Selected title, source and prompt rendered | 198/198 | 200/200 |
| Question uses a task skill | 124/198 | 200/200 |

Student 35 previously saw Financial Planning Analyst first and now sees Accounting Analyst. Shared terms such as "Intern" count less on their own, field and exact title count more, and an early-career preference limits the advantage a senior posting can get from location and schedule. Explicit senior targets remain eligible. Student 5's Product Data Analyst prompt now asks about Python instead of generic communication. The coach prefers a full skill phrase from the description, still distinguishes examples from skills to learn, and can use communication alone.

### Replay (Node 26.13.1)

- `node tests/student-matrix.mjs > student-results.json` emits all profiles, ranked jobs, reasons, cautions, prompts, evidence and checks. URLs identify synthetic rows; do not visit them.
- `node --test tests/student-matrix.test.mjs`: 5/42 on Version 14 with only the two new student-matrix files copied in; 42/42 on Version 15.
- `node --test tests/career-coach.test.mjs tests/career-research.test.mjs tests/student-journey.test.mjs tests/student-matrix.test.mjs`: 83/83.
- `node --test tests/*.test.mjs`: 511/511, no skips. Syntax checks passed for both changed modules and both new test files.

These are regression fixtures used to tune the changes, not a held-out benchmark. Each field has only one internship, so the other four results are related alternatives, not four more internships. Field hits do not establish eligibility, location or schedule fit. The real board matcher and coach renderer run locally with fixture responses and a minimal dialog stub. No hosted account, browser, external feed or application was exercised in this round.

## Round 1: reproduce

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
