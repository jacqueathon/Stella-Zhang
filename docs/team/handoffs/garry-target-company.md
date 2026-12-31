# Target a company in Standard

Garry Chilton (@garrychilton) · `garry/target-company` · Garry Version 24 · based on `6336600`. See the pull request for the final commit and validation results.

## Behavior

- Standard opens Résumés and Interview immediately. The networking goal counts one agreed introduction. Adding a person, changing their status or removing them has no effect on access to prep.
- The existing Anduril package uses a local mark and a charcoal header. The outreach list uses the same steps as To-do. The new styles apply only to the Standard company page.
- Hissy retains its introduction requirement. Switching back to Standard restores unsaved résumé text and rechecks the export notice. The underlying contacts, saved versions, source verification and sync rules are unchanged.
- This preserves the hidden entry points from #218. Use the existing Jobs history route with `jobTab` set to `package` in a signed-in test workspace. Restoring the menu item is a separate decision.

## Review

Run `node --test tests/*.test.mjs` on clean sources. Run `npm ci` and `npm run build:account` with the usual public account settings in a disposable copy.

1. At 0 of 1, edit a résumé, switch to Hissy and back, and confirm the unsaved text returns. Open Interview and select a question group.
2. Add a contact. The count should stay at zero until you record an agreement with a person or team. Set the status back to Messaged and verify both prep tabs still work.
3. Add the outreach steps to To-do twice. Verify there are no duplicate tasks. Check saved edits after a reload and keyboard access on a narrow screen.
4. Preserve the stylesheet loader from #232, the job navigation from #236 and the account build from #237 when integrating those changes.
