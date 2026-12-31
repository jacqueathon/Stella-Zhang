# Student journey and vacancy consistency

The starting point is the seven-page Student Journey Review shared on 30 December 2026. This change covers the website. The proposed 30–60 second video is deferred. The interactive demo keeps Maya and Jordan. The retired walkthrough and its sample résumé have been removed. No locally saved records are deleted.

## What to check

| Area | Expected behaviour |
| --- | --- |
| First visit | Both themes lead with “Get ahead of the hiring cycle.” A dated DoorDash example explains the change in adverts, an experience gap and one action. “See how it works” takes visitors straight to the dated vacancy example. |
| Demo and account | Choose a sample profile without creating an account. Select a portfolio project, review the task and find it in Tasks. The signup page goes straight to credentials. Personal profiles can skip the questionnaire, résumé and extra fields. |
| Home | The Daily briefing lines up with the surrounding cards. Hissy presents three updates at a time on desktop and one on phones. Check both arrows, pause, play and View all. |
| Hissy’s guide | Open the bottom-right Hissy bubble. Pick any of eight starting points, minimise the panel, press Escape or skip. On first use in an empty workspace, the full guide can open automatically on large screens. On smaller screens the launcher leaves room for the dashboard and mobile navigation. |
| Jobs | My matches keeps its own ranking. Explore jobs, My matches, Saved jobs and Company Insights use the same job detail and published overview for a verified listing. |
| Fit | Compare a quoted experience requirement with saved skills and any relevant résumé text. Check that an unknown skill, unavailable field or school affiliation is never presented as a proven gap, confirmed degree or guarantee of success. |
| Hiring Radar | Compare up to two employers. Separate local activity from broader counts. Check dates, department activity, seasonal evidence, news, sponsorship history and experimental forecasts. Follow a company, open its brief, review a question and filter its jobs. |
| Network and Tasks | Look for an approachable person with evidence of a relevant role or school. Direct profiles and searches are distinct. Review the suggested question, make a task and confirm its link to the job in Progress. No message is sent. |

## Daily briefing

The news desk advances by one update every eight seconds. Hovering over the list, focusing an item, expanding all updates or leaving the page pauses it. Reduced motion starts with a still frame and manual controls. The displayed date comes from the listing snapshot. Rotation never refreshes a feed, starts an AI job or changes the source timestamp.

Five additional updates cover the mix of roles, employer coverage, applications or saved jobs, task deadlines and an upcoming event. When evidence is missing the briefing offers a next step, such as preparing an interview question. The archived demo is labelled as sample data.

## Reproduce the original discrepancy

Use one synthetic account and the same saved skills throughout. The regression fixture uses the title and board identifier for DoorDash vacancy 8510190. Its catalogue key, story, contact and employer responses are test data. The archived vacancy may close.

1. Open My matches and refresh the example boards. Open the GTM Engineer vacancy. Check its approved overview, five skill tags, the two experience thresholds and the source links.
2. Add a preparation task with the option to save the job. Reopen it in Explore jobs and Saved jobs.
3. Open Hiring Radar, choose DoorDash and open Company Insights. Check the company question, then choose “View jobs at DoorDash” and open the vacancy.
4. Compare the fit, skills, evidence and preparation text with step 1. Check that the overview request used the same catalogue identifier and URL every time.
5. Review a follow-up question, save the task and locate it under Tasks. Check the alternative search clears the company filter. Repeat on a narrow screen and in the other theme.

## Data boundaries

- The job reader uses the existing catalogue and approved overview interfaces. When a saved or board listing lacks a catalogue key, it checks at most three search pages. It needs the same employer, title and posting identity. A title alone cannot match a role. If identity or publication cannot be confirmed, the reader explains what is missing. A read error has a retry action.
- Opening a card never submits an inference or publication request. Existing user-initiated report controls are separate. Résumé and contact comparisons run locally using the current workspace.
- The briefing samples the first local results page, recently checked matches and up to three followed employers. The comparison date is scoped to the current account in this browser. A different posting link with a matching company and title is only a possible repeat. The sample does not establish full-market coverage.
- Company activity cannot establish the reason for a particular vacancy. Past sponsorship is not a commitment. The fit labels are prompts for checking evidence. No application, hiring odds or matching scores are generated by these labels.
- Existing saved companies power following. Review the removal confirmation before unfollowing. Existing sync settings continue to govern user saves. No new schema, collectors, scheduled work, models or ranking changes are required.

## Checks run in isolation

All 581 tests passed with Node 24. Chromium used intercepted requests and local fixtures. The signed-in tests use a simulated account. Run from the repository root with Playwright and Chromium available. The browser scripts accept PLAYWRIGHT_MODULE_URL and PLAYWRIGHT_EXECUTABLE_PATH when needed.

```sh
mkdir -p .test-tmp
export TMPDIR="$PWD/.test-tmp"
node --permission --allow-child-process --allow-fs-read=. --allow-fs-write="$TMPDIR" --test --test-reporter=tap tests/*.test.mjs
node tests/account/synthetic-browser.mjs
node tests/account/journey-demo-browser.mjs
node tests/account/job-journey-browser.mjs
```

The demo test verifies that an old walkthrough link opens the profile picker, then saves a sample task in both themes at 1280, 390 and 320 pixels. It checks the briefing edges, reduced motion, automatic advance, wrapping, pause, expanded list and pop-up navigation. The job test covers all four entries in both themes at 1360 and 390 pixels. The existing account test covers desktop and mobile, including sign-out and account isolation. These checks do not verify the live inventory or production release status.

## Five-minute student pilot

Give a first-time student the site for five minutes without guidance. Record their first click, where they hesitate, whether they can explain a requirement in their own words and whether they can find a task they saved. Then ask the following questions.

1. What does HydraStack do?
2. What would you use it for that you would not usually do on LinkedIn?
3. Which employer would you prioritise, and why?
4. What would you do next?
5. Why would you return tomorrow?

This human test is still outstanding. Review any parallel changes to onboarding, job cards, matching and company briefs against these steps before combining them.
