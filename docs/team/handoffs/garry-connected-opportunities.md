# Connected opportunities, phase 1

Garry Chilton · `garry/connected-opportunities` · local preview on main `f468092`. Awaiting design approval. No publication or deployment.

Select a saved job title in Progress to see the original posting, note, application status and its follow-ups. Reuse the existing actions for creating, checking off and editing tasks. Practice suggestions require review before saving. For you and Up next can return to the existing saved card. No automatic stage changes, applications or messages.

## Data and cost

The role is a view over the existing saved lead and exact task source keys. No schema, backup, ranking, résumé, tracking, API, package or infrastructure change. Viewing the role adds no service requests. People and research use contacts and evidence already available. Practice uses the current matching job or a bounded in-memory cache of descriptions opened in the current session. Without fresh details it uses the saved title and optional pasted text. Editing tasks uses the normal workspace write and existing sync behavior. The local preview and tests use synthetic data, existing tools and no paid service. Recheck costs before publication.

## Integration review

Preserve #186 and #187 task links, exact-card navigation, backup and restore, the current For you layout and the existing application controls. Verify the Jobs redesign (#228), résumé intake (#222) and matching (#229) together and individually. Include #221 and #173 in the compatible set. Check #172 and its child #174 separately against their bases and current main because their older job-reading changes were superseded by #175. Do not merge or change other branches.

Run the full suite with `npm test` and build an account with fixture configuration. Run `node tests/account/connected-role-browser.mjs` with local Playwright and Chromium, optionally setting PLAYWRIGHT_MODULE_URL and PLAYWRIGHT_CHANNEL. Check exact job identity, keyboard return, narrow layouts, save and reload, local interview practice, people, research, follow-ups, and reuse of an opened job description. Refresh the PR inventory, review the exact tested commits and record final results before publishing.
