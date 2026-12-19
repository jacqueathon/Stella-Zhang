# Shaun Version 25 - Explain Atlas profile matches and align job actions

Branch shaun/atlas-match-evidence based on dd60554. Checkpoint SHA in PR.

Search cards use the returned headline and snippet to distinguish company and education fields from passing mentions. Strong requires both, Partial requires one or conflicting evidence, and Unclear covers missing or weak evidence. Company match is shown when no school is selected. These labels cannot verify current roles, graduation or hiring authority. Imported LinkedIn contacts use the company recorded in the contact list. No new requests or profile storage. Existing credit rules unchanged.

View job remains an external link styled like the adjacent networking button. Removed provider branding from the customer interface. Internal documentation and server integration remain unchanged.

42 focused tests passed. Local Chromium checks with simulated profiles covered 1200, 375 and 320 px, draft handoff and credit exhaustion. No live credits used. Merge to deploy the UI. Revert the checkpoint to undo it.
