# Connected opportunities, phase 1

Garry Chilton · `garry/connected-opportunities` · Garry Version 22 · base `main` at `6336600` including #235. The PR records the exact publication commit and final checks. Leave the merge to a teammate.

Select Open role on a saved job in Progress to see the original posting, note, application status and its follow-ups. Reuse the existing actions for creating, checking off and editing tasks. Practice suggestions require review before saving. For you and Up next can return to the existing saved card. No automatic stage changes, applications or messages.

## Data and cost

The role is a view over the existing saved lead and exact task source keys. No schema, backup, ranking, résumé, tracking, API, package or infrastructure change. Viewing the role adds no service requests. People and research use contacts and evidence already available. Practice uses the current matching job or a bounded in-memory cache of descriptions opened in the current session. Without fresh details it uses the saved title and optional pasted text. Editing tasks uses the normal workspace write and existing sync behavior. The local checks use synthetic data, existing tools and no paid service. No new service, package, scheduled work or schema change.

## Integration review

Keep the #186 and #187 task links, exact saved keys, backups, status edits, For you and #227 keyboard focus. Retain the shared #169 preview filter. The dashboard and planner use the same current saved leads for task links. The feed observes the existing successful listing read, skips cancelled reads and leaves the shared detail renderer unchanged. The editor still builds on demand, keeping the report and #236 brief actions together when combined.

Check both merge orders and run affected tests with #173, #221, #222, #228, #229, #232, #233, #234 and #236. Where other branches conflict with one another, compare against the same baseline and test distinct compatible groups. #172 and its child #174 already conflict with main after #175. Keep them separate. No other task branch is required for this feature. Refresh the inventory before merge.

Run `npm test` and `npm run build:account` using fixture configuration. With local Playwright, run `node tests/account/connected-role-browser.mjs` and `node tests/account/progress-board-browser.mjs`. Cover signed-in saved roles, persistence, local preparation, linked tasks, focus and narrow screens on their own and with the other changes. The PR lists the tested heads, results and limits.

## Card and role panel

The next unfinished task uses the existing To-do order. Manage retains notes, counts, date and editing. The application status promotes one action. Interview practice opens on the existing local question, with optional inputs under Tailor the question. The offer guide is static. Similar roles only compares active saved titles on this device. No new live search.

## Efficiency and scope

Reused the task comparator in a single pass, the linked task form, note editor, career comparison and modal. Dropped the old title-link styles, repeated practice link and always-visible practice form. Other saved roles at the same company are resolved only when opening research. Original summaries still serve other lead types and Manage.

All jobs remain searchable in Progress. On a long board, render six cards per stage, append six more when approaching the end and offer a keyboard button for the rest. Browsers without IntersectionObserver render all cards. Include the focused or expanded job through a filter or status change when it still matches. Every task toggle still uses the saved-state check from def1912 and updates only the linked summary and expanded history unless the underlying data changed.

Compared with def1912, offline Chrome at 360 × 740, 6× CPU slowdown, 100 jobs and 250 tasks first drew 24 cards and 715 elements instead of 100 and 2,991. Both versions counted all jobs and exposed all 100 distinct roles after expansion. Work for later cards moves to scroll or Show more. Browser Find only sees mounted cards. Use the Progress search to find any saved item.

Median click-to-frame times on the same synthetic data went from 2,090 to 1,147 ms on first open (four samples per build) and from 741 to 452 ms when reopening (six). Repeated follow-up completion took 357 to 353 ms. Repeat Practice rose from 91 to 204 ms. Results varied with host load. Check physical devices separately. No package, database or service change.

## Repeat interview practice

Reopen the last automatic question directly when the profile, role and posting inputs still match. The weak map holds at most one result per profile object in memory. It never stores pasted examples, edits made in the tailoring form or job notes. Notes come from the current lead on every visit. Expand Tailor the question to build the form. Keyboard and pointer activation use the same native summary element. Linked tasks are filtered and ordered when a view asks for them.

In a separate diagnostic with a saved title, opening Practice built 12 elements instead of 21. Reopening skipped the matching calculation and the temporary loading message. The browser test covers repeat visits, clearing private fields, changed matching inputs, current notes, keyboard focus and task creation. The first visit still needs the local career model. Reuse compareRole, loadCareerModel and selectTasks. This removes eager form construction and repeated comparisons. The existing CSS serves the same controls. Across the two changed modules, gzip size increases by 496 bytes when compressed separately. No extra request or dependency.

Against b2b0c37, offline Chrome with the same 100 jobs and 250 tasks at 6× recorded median times of 109 to 102 ms when returning through Progress and 88 to 51 ms when trying again immediately (six repeated rounds per build). First Practice took 510 to 348 ms (four first rounds). Some control timings moved in both directions. Initial Progress took 854 to 1,093 ms and repeated follow-up completion took 253 to 365 ms. The Progress renderer and task update code are unchanged. Compare paired tests before attributing differences to code.

In a separate 100-job comparison, the two builds alternated each action, changing the order each round. The median return through Progress took 85 to 46 ms and immediate retry took 76 to 44 ms across eight repeated rounds. Both improved in all eight pairs. This measured the feature at 8aa1b11 before compatibility edits. Timing outside Practice varied across sessions. Check real devices separately.

Against main, application code adds 585 lines and removes 70 (net +515). Tests add 495 and remove 1 (net +494). Documentation adds 43 lines and removes 0 (net +43). No other changes or binaries.

## Garry Version 27 · 31 December 2026 UTC

Reuse one offline setup for Progress and connected jobs. Record the displayed state after rendering cards so the search improvements in #237 apply independently. #234 shares the same helper. Together the three browser suites save 16 test lines.

Against main 6336600, 554 Node tests and the build passed. The eight Garry branches passed 584 tests together. All 84 Chrome screenshot pairs matched across six widths in both themes. This branch combines cleanly with #236. Its conflicts with #222, #228, #233 and #234 remain separate. Drafts #172 and #174 still need their existing conflicts resolved. Application +585 / −70 (+515), tests +515 / −21 (+494), documentation +49 / −0 (+49), other +0 / −0 (0). No binary changes.
