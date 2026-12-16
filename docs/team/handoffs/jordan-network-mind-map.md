# Task handoff: Network mind map for Priority contacts

- Contributor / GitHub username: Jordan Cheng
- Task branch: jordan/network-mind-map
- Latest main commit integrated: 29f7c0d (Merge pull request #31)
- Checkpoint label: Jordan Version 1 - Add network mind map for Priority contacts
- Checkpoint commit: see pull request / session message (this file is in that commit)
- Pull request: see the pull request opened from jordan/network-mind-map
- Status: pushed, PR open

## Goal
Give **My network → Priority contacts** an interactive mind map alongside the existing cards, so a student can see contacts grouped by industry and explore them as leads.

## Completed
- **Cards | Mind map** switch on Priority contacts. Cards stays the default; the map state lives for the session only.
- `dist/network-map.mjs`: radial layout (you → industries → people), markup, the hover summary window (Name, Position/Title, Industry, Company, Location, LinkedIn URL), expandable lead cards, and session-only map edits (moved nodes, industries in the trash).
- `dist/network-map-motion.mjs`: startup sequence (name fades in, spins 360° on a spring into the initials node, industries and people bloom out with links drawing in), drag-to-pan, node dragging with press-and-hold or >5px movement, drag-to-trash for industries (Delete key too), Recenter and Replay / Reset.
- `dist/network-map-physics.mjs`: edge-attached cubic Bezier links whose control points depend on the angle and distance between nodes (stroke tapers with distance), and "bubble space" collision repulsion (node radius + 24px) that slides displaced nodes into open space while the root and its name stay anchored.
- `dist/network-map.css`: map, intro, trash, hold and drag styles; a stacked list layout under 760px; reduced-motion support.
- `dist/data.mjs`: an `industry` for each of the six contacts, based on their employer.
- `dist/app.mjs`: the view switch, click handling (`contact-view`, `map-person`, `map-branch`), keeping the map in sync with search and Saved only, and installing the tips and motion modules.
- `dist/demo/index.html`, `dist/account/index.html`: load `network-map.css`.

## Decisions
- Industry labels were added by hand from each contact's company: Defense technology (Anduril), Automotive (Honda), Automotive finance (Hyundai Capital), Video games (Blizzard, Riot), Medical devices (Edwards). Change them in `data.mjs` if the team prefers other wording.
- Dropping an industry in the trash only hides it (and its people) from the map until Replay / Reset. Nothing is deleted from saved data, and the Cards view is unaffected.
- Industries and people are both draggable; dragging an industry brings its people along. Only industries can be trashed.
- On phones (<760px) the map becomes an indented list: no dragging, trash or line drawing.

## Validation
- `npm test`: 93 tests, 93 pass (new: `tests/network-map.test.mjs`, `tests/network-map-physics.test.mjs`).
- Headless Chrome (Playwright, 1440×1000 and 390×844): intro sequence frames; hover window fields; expand/collapse; fold; search and Saved only dimming; keyboard focus and Escape; pan; Recenter; industry and person dragging; bounding-box overlap check across all nodes at rest, mid-drag, over the root, after drop, after trash and after reset (no overlaps); trash arming and removal; Delete key; Replay / Reset; reduced motion; phone layout. No page errors.
- Not checked: real Safari / WebKit (not available in the environment), touch devices.

## Remaining work
- Try it on Safari and a touch screen.
- If contacts are added, give each an `industry`; without one they fall under "Other industries".

## Conflicts or questions
None with current main.

## Local work
None.
