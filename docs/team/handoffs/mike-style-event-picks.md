# Task handoff: Events matched to the career style questionnaire

- Contributor / GitHub username: Mike Khant / mikekhant
- Task branch: mike/style-event-picks
- Latest main commit integrated: 24975d5
- Checkpoint label: Mike Version 9 - Match events to the career style questionnaire
- Checkpoint commit: see pull request/session message
- Pull request: not opened yet
- Status: local only

## Depends on
This branch is built on top of **mike/event-dossier** and **mike/career-style-questionnaire** and contains both. Merge those two first; this branch then adds only its own small change. It cannot be merged on its own without them.

## Goal
Make the questionnaire lead somewhere: once a student has said which industries and roles they want and answered the questions, point them at the events where they can meet people who do that work.

## Completed
- The questionnaire results gain **Where to meet people who do this work**: up to two upcoming events, each with its fit, the main reason and an **Open dossier** button.
- Event relevance (dossier score, reasons, the home page's next event) now also uses the target industries and roles from About you, and the three closest kinds of work once all sixteen questions are answered.
- A dossier says where a reason came from, for example "you listed Healthcare & life sciences as a target industry" or "your career style answers point towards data & business analytics".

Files: new `dist/style-events.mjs`, `tests/style-events.test.mjs`; small changes in `dist/event-dossier.mjs` (one more source of themes; `configureDossier`, following `configureOutlook` in `role-outlook.mjs`), `dist/career-style-view.mjs` (results accept an extra section), `dist/career-style.css`, `dist/app.mjs` (one line links the two; results pass the events in).

## Decisions
- The saved profile is never changed. The questionnaire's answers are combined with it only when an event is judged.
- A subject suggested by the questionnaire counts 1.5, once, however many kinds of work point to it. A stated focus counts 3 and a stated industry or role 2, so what the student says outright always outweighs what the questions infer.
- Kinds of work are used only when every question is answered.
- Rule-based throughout. No AI service is called.

## Validation
- `node --test tests/style-events.test.mjs`: 6 tests, 6 pass.
- `node --test tests/*.test.mjs`: 175 tests, 169 pass, 6 fail. The same 6 fail on `main` (24975d5) and are fixed by `mike/fix-stale-tests`.
- Headless Chrome (Playwright), demo profile Jordan: 12 checks pass, 0 JavaScript errors (no questionnaire reasons before it is taken; results list one or two events between the kinds of work and the buttons; Open dossier closes the results and opens the right event; the health care event rises from 60 to 100 after health care is chosen as a target industry and the dossier says why; survives a reload; fits a 390px screen).
- Not tested: the signed-in dashboard against Supabase.

## Remaining work
None known.

## Conflicts or questions
None beyond the dependency above.

## Local work
None.
