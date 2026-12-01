# Task handoff: New Hydra Stack logo

- Contributor / GitHub username: Mike Khant / mikekhant
- Task branch: mike/new-logo
- Latest main commit integrated: fa2a27e
- Checkpoint label: Mike Version 1 - Add new Hydra Stack logo
- Checkpoint commit: see pull request/session message
- Pull request: see GitHub
- Status: PR open

## Goal
Replace the "H" block mark with a logo that says "Hydra Stack" at a glance.

## Completed
Redrew `dist/logo.svg` (same 48×48 viewBox and 13px rounded tile, so no layout or CSS change is needed). The mark shows three stacked layers (the stack) with three heads rising from the top layer (the hydra, and a nod to the three student paths). Colors stay in the existing navy/sky-blue palette: tile gradient #1f5aa6 → #12243d, layers #5f8fcf / #8fb6e6 / #b8d6f5, heads white.

The file is used as the sidebar brand, the mobile top-bar brand, the landing-page brand, and the browser tab icon on both the main app and the new customer account page (`dist/account/index.html`), so they all update together.

## Decisions
- Kept the existing tile shape and size so the wordmark spacing is unchanged.
- Did not touch the strawberry and eggplant logos (Garry's and Joe's work) or the "hydra/stack" wordmark text.

## Validation
- `xmllint --noout dist/logo.svg`: valid XML.
- Rendered with rsvg-convert at 256px, 37px (sidebar size) and 16px (tab icon) and compared against the old logo.
- No JavaScript changed, so the Node syntax checks and tests are unaffected; they were not run in this session.
- Not yet checked in a live browser: please look at the Vercel preview on desktop and mobile before merging.

## Remaining work
Team review of the design. Easy to tweak colors or proportions if the team prefers.

## Conflicts or questions
None. Other branches do not modify `dist/logo.svg`.

## Local work
None.
