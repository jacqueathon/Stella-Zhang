# Task handoff: Event dossier

- Contributor / GitHub username: Mike Khant / mikekhant
- Task branch: mike/event-dossier
- Latest main commit integrated: 24975d5
- Checkpoint label: Mike Version 3 - Add event dossier with itinerary, speakers and questions
- Checkpoint commit: see pull request/session message
- Pull request: not opened yet
- Status: local only

## Goal
Give a student a briefing for one networking event: the itinerary, who is speaking, what to ask them, and why the event or speaker matters for the student's target role or industry.

## Completed
- **Network → Events → Open dossier** on every event card, and from the event details dialog. The dossier replaces the event list and has a back link.
- A dossier shows: date, time, venue, cost and audience; a relevance score with the reasons for it and what falls outside the profile; the itinerary as a timeline with the student's priority sessions marked and a tip on which networking break to use for which speaker; one card per speaker (most relevant first) with why to talk to them, how to approach them and three questions; questions for other attendees; a 20-second introduction; a before / on the day / afterwards checklist; **Add 3 prep tasks to To-do**; Save event; Print; and the source link.
- **Add an event**: paste the text of any event page. The app reads the title, date, time, venue, cost, agenda and speakers, shows them in a form to correct, then saves the event to the workspace and opens its dossier. Added events can be removed.
- **Eight researched events** for UCI / Orange County / Los Angeles students, read from organiser or listing pages on 19 Dec 2026 (`dist/event-data.mjs`). This also fixes the empty **Upcoming** filter noted in PR #23. The two November events remain as past examples.
- The home page shows the best-matching upcoming event when one scores 30 or more.
- Exports already include added events; **Restore backup** now keeps them.

Files: `dist/event-data.mjs` (data), `dist/event-dossier.mjs` (pure logic), `dist/event-dossier-view.mjs` (markup), `dist/event-dossier.css`, hooks in `dist/app.mjs`, one line in `dist/workspace-backup.mjs`, `tests/event-dossier.test.mjs`.

## Decisions
- **No AI service.** Questions, relevance and tips come from fixed rules over the event record and the profile, in line with the README ("No live language model or paid AI API is called by the app"). Results are repeatable and nothing leaves the browser.
- **Relevance** compares a shared list of 12 themes. The event's first listed theme counts fully, later ones less; the student's themes come from focus, target industries, target roles, skills and goal. The dossier says plainly when an event is outside the profile. A campus career fair never scores below 55.
- **Questions** depend on the speaker's kind of role (leader, founder, academic, journalist, clinician, security lead, recruiter and so on), their session title and the student's top two skills. They never assert facts about the person beyond the published title, organisation and session.
- The stylesheet is added by the module at run time, so neither `demo/index.html` nor `account/index.html` changes. Works for signed-in customers because the dashboard shares `app.mjs`; added events are stored in the browser workspace like tasks and leads.
- Works in both the demo and the signed-in dashboard. No database change.

## Validation
- `node --check` on the five changed or new modules: pass.
- `node --test tests/event-dossier.test.mjs`: 11 tests, 11 pass.
- `node --test tests/*.test.mjs`: 159 tests, 153 pass, 6 fail. The same 6 fail on `main` (24975d5) and are fixed by `mike/fix-stale-tests`; none involve this change.
- Headless Chrome (Playwright) against `dist/` served locally, demo profiles Maya and Jordan: 21 checks pass, 0 JavaScript errors. Covered: home card, 10 events listed, Upcoming shows 8, dossier opens with 11 itinerary items and 16 speakers, copy questions, add prep tasks (3 appear in To-do), save event (appears in My progress), open dossier from the details dialog, paste → review → dossier, added event survives reload and can be removed, career-fair dossier with no speakers, 390px width has no sideways scroll.
- Not tested: the signed-in dashboard against the real Supabase project (no access from this workspace); printing on paper.

## Remaining work
- Event data is a snapshot. Speakers, prices and one cancellation were already changing when researched; each record carries a caution and a source link. Someone should refresh `dist/event-data.mjs` periodically.
- The paste reader handles common layouts (time-first agenda lines, "Name, Title, Organisation" speaker lines). Unusual pages will need manual edits in the review form.
- README is not updated in this branch to avoid colliding with other open work; add a row for the dossier when this merges.

## Conflicts or questions
- UCI's Winter Career & Internship Fair (28 Jan 2027) was marked cancelled on Handshake when checked, so the spring fair is listed instead. Worth a human check.
- Touches the Events part of `dist/app.mjs` only (event card, event list, event details, record lookup, click and submit handlers, one line on the home page).

## Local work
None.
