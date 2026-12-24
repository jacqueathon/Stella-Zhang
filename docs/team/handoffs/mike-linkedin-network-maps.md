# Task handoff: LinkedIn network maps

- Contributor / GitHub username: Mike Khant / mikekhant
- Task branch: mike/linkedin-network-maps
- Latest main commit integrated: 24975d5
- Checkpoint label: Mike Version 6 - Add LinkedIn network maps by company, industry, type, role and date
- Checkpoint commit: see pull request/session message
- Pull request: not opened yet
- Status: local only

## Goal
From a student's LinkedIn connections, build separate visual maps sorted by the company people work at, their industry, the type of person (recruiter, early career, manager, director, C-suite, student and so on), and other useful filters.

## Important: LinkedIn changed its export
From **20 December 2026** LinkedIn's connections export no longer includes each connection's company, job title or email; it keeps name, profile link and connection date. This was reported by TechRadar, Privacy Affairs and others quoting LinkedIn's "Download your data" help page; LinkedIn's own page could not be fetched from this workspace. Joseph's existing Social Capital tab reads company and job title from that file, so with a new export everyone lands in "Other". This branch makes the tab work with both old and new files.

## Completed
- **Network → Social Capital → Network maps**: five maps of the loaded network, each a bubble map around "You":
  - **Company**, **Industry**, **Type of person** (Recruiters & talent, C-suite & founders, Directors & VPs, Managers, Senior specialists, Early career, Students & interns, Academics), **What they do** (13 kinds of work from job titles), **When you connected** (last year, 1–3, 3–6, over 6 years).
  - Bubble size is the number of people; colour is the existing reach tier. At most 12 bubbles; smaller groups merge into "N other companies".
  - Selecting a bubble lists its people (most senior first) with a LinkedIn profile link when the export has one, a breakdown by a second dimension, and one line of advice.
  - Filters across all maps: search, **In hiring roles**, **Connected in last 2 years**.
  - A line under the maps names companies from the student's top job matches where they know nobody.
- **Works with the new, thinner export:**
  - A names-only file is recognised and explained; the date map works immediately.
  - **Add details** beside any person, or **Paste a list of details** (name, company, job title per line; spreadsheet rows work), fills in company and title. Unmatched or ambiguous names are reported, not guessed.
  - Selecting several files combines them: an older full export fills in a newer one, matching people by profile link, else by name.
  - Details the student types are saved in the browser workspace and re-applied whenever a file is loaded. They flow into the existing reach map, target-role cards and hiring-power cards as well. The imported file itself is still held in memory only.
- The start screen gains a short guide to requesting the file and a note about the change.
- Restore backup keeps added details.

Files: `dist/network-lenses.mjs` (pure logic), `dist/network-lenses-view.mjs`, `dist/network-lenses.css`, `dist/social-capital-view.mjs` (optional `lens` argument, guide on the start screen), hooks in `dist/app.mjs`, one line in `dist/workspace-backup.mjs`, `tests/network-lenses.test.mjs`.

## Decisions
- **No LinkedIn API.** LinkedIn only gives ordinary apps a member's name, photo and email at sign-in; reading connections needs partner approval. The export file is the only route, so the feature is built on it. Sign-in with LinkedIn is a separate branch.
- Types and kinds of work are estimated from job-title keywords, like the existing industry estimate from company names. They will be wrong for unusual titles; **Add details** lets the student correct them.
- `renderCapital` only shows the maps when given `lens`, so its existing callers and tests are unchanged.
- The network with added details is rebuilt from the existing `net` and cached, so the code that loads files is barely touched (one line, to combine several files).

## Validation
- `node --check` on the five changed or new modules: pass.
- `node --test tests/network-lenses.test.mjs`: 12 tests, 12 pass (grouping, fixed order, filters, bubble layout without overlap on one and two rings, names-only export, added details, pasted list, combining exports, target gaps, escaping, backup).
- `node --test tests/*.test.mjs`: 160 tests, 154 pass, 6 fail. The same 6 fail on `main` (24975d5) and are fixed by `mike/fix-stale-tests`.
- Headless Chrome (Playwright), demo profile Maya, with two fixture files written for this check (an old-format export with 12 people and a new-format export with 15): 17 checks pass, 0 JavaScript errors. Covered: guide on the start screen, five maps on the sample network, selecting a bubble, breakdown, search keeps focus, hiring filter, target gaps, names-only file explained, date map without details, add details for one person (also raises the existing reach-map bubble), paste a list with an unmatched line, details re-applied after reload, two files combined to 15 people with no banner, profile links, phone width.
- Not tested: a real LinkedIn export (none available here; fixtures follow the documented column names) and the signed-in dashboard against Supabase.

## Remaining work
- Try it with a real export from before and after 20 December.
- The sample network has no profile links, so the Profile link is only seen with a real file.
- README is not updated in this branch to avoid colliding with other open work.

## Conflicts or questions
- The Social Capital notice still says nothing is saved; with this branch, details the student types are saved in the browser. The maps' banner and forms say so, but the team may want to reword Joseph's notice.

## Local work
None.
