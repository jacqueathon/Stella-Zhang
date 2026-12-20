# Task handoff: Live network map with your own contacts

- Contributor / GitHub username: Mike Khant / mikekhant
- Task branch: mike/live-network-map
- Latest main commit integrated: 24975d5
- Checkpoint label: Mike Version 4 - Add own contacts that update the network map live
- Checkpoint commit: see pull request/session message
- Pull request: not opened yet
- Status: local only

## Goal
Let a student add people they know, and have the network bubbles update as soon as a contact is added, without a reload.

## Completed
- **Network → Priority contacts → Add a contact**: name, company or school, job title, industry, city, how you know them, optional LinkedIn profile and notes.
- The new contact appears straight away as the first card and as a node on the **Mind map**, under its industry. A new industry creates a new branch. The new card or node pulses once so it is easy to spot (a static outline when reduced motion is on).
- A second tab or window showing the same profile redraws itself when a contact is added, edited or removed elsewhere.
- **Social Capital** counts added contacts in its reach bubbles once a sample network or LinkedIn export is loaded, so those bubbles grow too.
- Own contacts open their own dialog: how you know them, notes, an editable check-in note (template, not sent), Track in my progress, Plan a conversation, Edit, Remove.
- A crowded branch on the mind map now shows only the people that fit (newest first) and says how many, for example "8 leads · 4 shown". Everyone stays in the card view. Branches with few people are laid out exactly as before.
- Exports already include contacts; **Restore backup** now keeps them.

Files: `dist/own-contacts.mjs` (pure logic), `dist/own-contacts-view.mjs` (form and dialog), hooks in `dist/app.mjs`, `dist/network-map.mjs` (branch capacity, own-contact markers), `dist/network-map.css`, one line in `dist/workspace-backup.mjs`, `tests/own-contacts.test.mjs`.

## Decisions
- Contacts are stored in the browser workspace (`state.contacts`) with tasks and leads, for both the demo and signed-in dashboards. No database change. Up to 200 contacts.
- Only LinkedIn profile links (`linkedin.com/in/...`) are accepted for the link field, matching what the cards already recognise.
- The same person at the same company cannot be added twice.
- Removing a contact also removes it from My progress and deletes its draft note. Conversation plans are kept because they hold free text.
- The meeting form and the record index are not edited directly; own contacts are added to the record index from `syncDeck`, and "Plan a conversation" fills the existing form. This keeps the change away from lines other open work touches.

## Validation
- `node --check dist/app.mjs dist/network-map.mjs dist/own-contacts.mjs dist/own-contacts-view.mjs`: pass.
- `node --test tests/own-contacts.test.mjs`: 9 tests, 9 pass.
- `node --test tests/*.test.mjs`: 157 tests, 151 pass, 6 fail. The same 6 fail on `main` (24975d5) and are fixed by `mike/fix-stale-tests`.
- Headless Chrome (Playwright), demo profile Alex: 18 checks pass, 0 JavaScript errors. Covered: card appears without reload and is highlighted, map gains the node and a new branch, a second tab updates on its own, contact dialog, plan a conversation prefilled, tracked contact in My progress, Social Capital bubble count goes up by one, edit, duplicate refused, bad link refused, remove, contacts survive reload, crowded branch label, phone-width form.
- Not tested: the signed-in dashboard against the real Supabase project (no access from this workspace).

## Remaining work
- Contacts are per browser. Syncing them to the account would need a new table and is not part of this branch.
- With no sample or LinkedIn file loaded, Social Capital still shows its start screen; added contacts appear there only after one is loaded.
- README is not updated in this branch to avoid colliding with other open work.

## Conflicts or questions
- Touches the Priority contacts part of `dist/app.mjs`, `personDetail`, `syncDeck`, the two places Social Capital data is loaded, and adds new handlers.

## Local work
None.
