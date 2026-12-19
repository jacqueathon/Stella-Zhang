# Atlas search badges

Shaun Version 21 on shaun/atlas-search-badges from 2886c5f. Checkpoint recorded in PR.
The three search controls share the existing per-account allowance. Each button has a decorative gold diamond. Only the shared notice shows remaining searches. Buttons retain keyboard focus outlines and reference the shared quota description. External links remain free. No changes to billing, API or quota enforcement.
Validation: node --test tests/*.test.mjs (29 targeted tests), local Chromium with mocked responses at 1200, 375 and 320 CSS pixels. No Brave search called. Check the signed-in Jobs panel after merge. Revert the PR to roll back.
