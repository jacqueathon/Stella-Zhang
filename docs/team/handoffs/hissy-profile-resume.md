# Hissy’s profile and résumé persistence

Shaun Version 209 on `xzacutionar/hissy-profile` branches from `0d21a6d`. The pull request records the exact checkpoint.

## What changes

The existing profile importer reads a local file and offers selected education and projects. It never saved the main résumé. This change keeps that choice and adds an explicit **Save as main résumé** option in Hissy’s signed-in profile. The browser file input will still be empty after refresh. The status card reports whether the main text is available on the account or in this browser. It cannot reconstruct a past upload.

- Status uses the signed-in owner, browser workspace and a filtered count-only request. A questionnaire, a tailored application or a populated profile alone cannot establish that a main résumé exists. A failed read allows retry.
- Choosing a file starts local extraction. Review the text before saving it. The 20,000-character limit matches the existing main résumé editor. The original file stays on the device. A separate workspace save is needed to apply selected fields.
- Review of a saved copy is opt-in. Saving uses the existing private vault and browser workspace with the same lock and revision checks. The save preserves unrelated account fields, asks before replacement, and respects a browser’s paused sync. A rejected save retains the text for retry.
- Standard keeps its current profile importer. No schema, matching, collector, model, workflow or deployment configuration changes. Coordinate any later changes to the account form in #222. Its mandatory upload is outside this change.

## Verification

- `node --test tests/{account-entry,account-settings,account-workspace-store,career-vault,hissy-workspace,profile-resume,profile-switch,resume-integrity-vault,resume-review}.test.mjs` passed all 58 tests. The profile-switch test needed a mock for the guide sibling already mounted on main. Its original assertions remain.
- `CHROMIUM_PATH=/tmp/chromium node tests/account/hissy-profile-browser.mjs` passed using offline synthetic accounts. Set CHROMIUM_PATH to a local Chromium executable or use the Playwright-installed browser. The check covers explicit save, retry, mobile refresh, review, theme change and switching owners.
- Additional offline runs covered generated DOCX and text PDF input. The local PDF reader used pdfjs-dist 5.6.205. Verify the deployed reader too. Standard and Hissy were inspected at desktop and mobile widths.

## Preview check

Use an authorised test account and a synthetic file. In Hissy’s theme, open My profile, choose a file, review the extracted text, save it, refresh, then review the saved details. Check a second browser for the account copy and verify that private sync can remain paused on the first. Tests did not write to a live account. Leave production deployment for a separate review.
