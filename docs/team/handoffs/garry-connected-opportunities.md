# Connected opportunities, phase 1

Garry Chilton · `garry/connected-opportunities` · local preview on main `f248eea` including #230. The published version number is unassigned. Awaiting approval. No push or deployment.

Select Open role on a saved job in Progress to see the original posting, note, application status and its follow-ups. Reuse the existing actions for creating, checking off and editing tasks. Practice suggestions require review before saving. For you and Up next can return to the existing saved card. No automatic stage changes, applications or messages.

## Data and cost

The role is a view over the existing saved lead and exact task source keys. No schema, backup, ranking, résumé, tracking, API, package or infrastructure change. Viewing the role adds no service requests. People and research use contacts and evidence already available. Practice uses the current matching job or a bounded in-memory cache of descriptions opened in the current session. Without fresh details it uses the saved title and optional pasted text. Editing tasks uses the normal workspace write and existing sync behavior. The local preview and tests use synthetic data, existing tools and no paid service. Recheck costs before publication.

## Integration review

Preserve #186 and #187 task links, exact-card navigation, backup and restore, the current For you layout and the existing application controls. Verify the Jobs redesign (#228), résumé intake (#222) and matching (#229) together and individually. Test shared styles (#232), follow-up cleanup (#233), Company Insights (#234), #221 and #173 in the combined build. Repeat the integration checks on the exact heads before publication. Check #172 and its child #174 separately against their bases and current main because their older job-reading changes were superseded by #175. Do not merge or change other branches.

Run the full suite with `npm test` and build an account with fixture configuration. Run `node tests/account/connected-role-browser.mjs` with local Playwright and Chromium, optionally setting PLAYWRIGHT_MODULE_URL and PLAYWRIGHT_CHANNEL. Check exact job identity, keyboard return, narrow layouts, save and reload, local interview practice, people, research, follow-ups, and reuse of an opened job description. Refresh the PR inventory, review the exact tested commits and record final results before publishing.

## Card and role panel

The next unfinished task uses the existing To-do order. Manage retains notes, counts, date and editing. The application status promotes one action. Interview practice opens on the existing local question, with optional inputs under Tailor the question. The offer guide is static. Similar roles only compares active saved titles on this device. No new live search.

## Efficiency and scope

Reused the task comparator in a single pass, the linked task form, note editor, career comparison and modal. Dropped the old title-link styles, repeated practice link and always-visible practice form. Other saved roles at the same company are resolved only when opening research. Original summaries still serve other lead types and Manage.

All cards remain searchable and their application controls stay mounted. Manage builds and removes its own editor. A linked checkbox updates the matching summary and expanded history in place. Another tab can change the same workspace, so compare the displayed data with the locked snapshot and keep the full refresh for concurrent changes, searches and filters.

Compared with 9d5eb4f, local Chrome at 360 × 740, 6× CPU slowdown, 100 synthetic jobs and 250 tasks gave the following repeat timings. Completing a follow-up took 939 → 282 ms, opening Progress 624 → 667 ms, opening a role 357 → 335 ms, and practice 111 → 99 ms. Each median uses six observations per build from click handling to the animation frame after the requested state appeared. The board opening needs more profiling. First loads, physical devices and account sync can differ. Dropped experimental offscreen layout after it delayed the first practice question.

Against main, application code adds 466 lines and removes 61 (net +405). Tests add 394 and remove 1 (net +393). Documentation adds 29 and removes 0 (net +29). No other changes or binaries.
