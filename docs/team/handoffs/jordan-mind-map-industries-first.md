# Task handoff: Mind map opens with industries only

- Contributor: Jordan Cheng
- Task branch: jordan/mind-map-collapsed-start
- Checkpoint label: Jordan Version 16 - Start the mind map with industries only

## Goal
On My network > Priority contacts > Mind map, show only the profile and its industries at startup. Clicking an industry opens its leads.

## Behaviour
- Opening the map, switching back to it from Cards, and Replay / Reset all start with every industry folded. Several industries can be open at once; clicking an open one folds it and closes any lead card inside it.
- Search and Saved only open the industries that contain a match, so results are never hidden. They fold back when the filter is cleared, except industries the person opened.
- Saving a new contact opens its industry, so the new person is visible straight away.
- Leads spring out of their industry. People follow an industry that was moved while folded.
- Reduced motion, keyboard and the phone list work the same way.
- An arrow on each industry shows whether it is open. The old dashed outline and "folded" label are gone.

## Files
`dist/network-map.mjs`, `dist/network-map-motion.mjs`, `dist/network-map.css`, the mind map parts of `dist/app.mjs`, `tests/network-map.test.mjs`.

## Validation
- `npm test`: 304 tests, 301 pass. The 3 failures (signed-in mount, profile switching, My progress restore) also fail on main without this change.
- Headless Chrome at 1440x1000 and 390x844 with a demo profile: start, open, fold, drag while folded, replay, search, Saved only, keyboard, Cards and back, add a contact, reduced motion. No overlaps or page errors.
- Not checked: Safari, touch devices, or a signed-in account with the shared directory.
