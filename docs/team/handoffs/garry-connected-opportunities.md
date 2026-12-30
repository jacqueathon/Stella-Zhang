# Connected opportunities, phase 1

Garry Chilton · `garry/connected-opportunities` · local preview on main `f468092`. Awaiting design approval. No publication or deployment.

Select Open role on a saved job in Progress to see the original posting, note, application status and its follow-ups. Reuse the existing actions for creating, checking off and editing tasks. Practice suggestions require review before saving. For you and Up next can return to the existing saved card. No automatic stage changes, applications or messages.

## Data and cost

The role is a view over the existing saved lead and exact task source keys. No schema, backup, ranking, résumé, tracking, API, package or infrastructure change. Viewing the role adds no service requests. People and research use contacts and evidence already available. Practice uses the current matching job or a bounded in-memory cache of descriptions opened in the current session. Without fresh details it uses the saved title and optional pasted text. Editing tasks uses the normal workspace write and existing sync behavior. The local preview and tests use synthetic data, existing tools and no paid service. Recheck costs before publication.

## Integration review

Preserve #186 and #187 task links, exact-card navigation, backup and restore, the current For you layout and the existing application controls. Verify the Jobs redesign (#228), résumé intake (#222) and matching (#229) together and individually. Include #230 (documentation), #221 and #173 in the compatible set. Check #172 and its child #174 separately against their bases and current main because their older job-reading changes were superseded by #175. Do not merge or change other branches.

Run the full suite with `npm test` and build an account with fixture configuration. Run `node tests/account/connected-role-browser.mjs` with local Playwright and Chromium, optionally setting PLAYWRIGHT_MODULE_URL and PLAYWRIGHT_CHANNEL. Check exact job identity, keyboard return, narrow layouts, save and reload, local interview practice, people, research, follow-ups, and reuse of an opened job description. Refresh the PR inventory, review the exact tested commits and record final results before publishing.

## Card and role panel

The next unfinished task uses the existing To-do order. Manage retains notes, counts, date and editing. The application status promotes one action. Interview practice opens on the existing local question, with optional inputs under Tailor the question. The offer guide is static. Similar roles only compares active saved titles on this device. No new live search.

## Efficiency and scope

Reused the task comparator in a single pass, the linked task form, note editor, career comparison and modal. Dropped the old title-link styles, repeated practice link and always-visible practice form. Other saved roles at the same company are resolved only when opening research. Original summaries still serve other lead types and Manage.

Compared with preview babb173, a fresh desktop fixture made the same 131 requests through two opens, then fetched the existing career model once for practice. Zero new service reads. Card elements increased from 44 to 49, panel elements from 69 to 78, practice elements fell from 33 to 31. The six changed browser files total 61,091 bytes gzipped separately, up 2,367 bytes, including the on-demand progress styles.

Against main, application code adds 396 lines and removes 39 (net +357). Tests add 337 and remove 0 (net +337). Documentation adds 27 and removes 0 (net +27). No other changes or binaries.
