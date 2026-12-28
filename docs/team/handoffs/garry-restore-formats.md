# Restore progress from HydraStack reports

Garry Chilton (@garrychilton) · `codex/garry-restore-formats` · base `dc652da`

**Garry Version 7 - Restore progress from PDF and Excel alongside JSON**

The PR records the checkpoint hash. Leave the branch open for teammate review.

## Behavior

Open **My progress → Restore backup**. The PDF, Excel and JSON rows match the Export picker in #179. The two features can merge independently. The Restore rules load outside the dashboard's motion media query.

- Select a HydraStack text PDF or a four-sheet Excel export up to 10 MB. Review the available groups, skipped entries and duplicates before saving. Comparing the report name with the active profile is a guard against mistakes. Reports contain no account ID.
- Imported groups add recoverable saved items, tasks and conversation plans. The write checks for duplicates again against the latest local data. Existing IDs and edits take precedence. Unknown or ambiguous leads, including external postings without a unique local match, are skipped. Reports lack private drafts and may lose formatting. Scans, password-protected PDFs and arbitrary spreadsheets are unsupported.
- A valid JSON backup for the same profile still requires an explicit replacement confirmation. Signed-in restores use the existing local recovery copy and pause sync. Resume sync to merge changes.
- The file is read locally. The account build prepares the pinned PDF.js reader automatically. For the standalone demo run `npm ci --ignore-scripts` and `npm run build:pdf` before serving `dist/`.

## Verification

- `node --check` on every changed module and `git diff --cached --check` passed.
- `npm test` passed 370 tests in a clean snapshot and 380 in a temporary combination with #179, #178, #173, #168 and #180.
- `npm ci --ignore-scripts --no-audit --no-fund` and `npm run build:account` passed in a disposable copy with synthetic local configuration.
- `git merge-tree --write-tree --name-only` showed no new conflicts against the seven open PRs. #172 has existing Jobs conflicts on main. #174 targets #172 and also overlaps main. Neither was integrated.
- In the local demo combined with #179, verified the desktop and narrow layouts. Imported a generated Excel export with tasks deselected, then a synthetic text PDF. Three duplicates were skipped, the remaining task was added and persisted across reload. JSON preview, cancellation, profile mismatch, failed write and retry are covered by the automated suite.

## Teammate review

Please try a browser-printed PDF with your usual print settings and a signed-in test profile. Report layout varies by printer. After #179 and this PR land, update the older JSON-only sentence in the export instructions to specify full replacement. That exact line is edited in #179. The separate restore instructions cover all three choices.
