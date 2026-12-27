# Progress export formats

Garry Chilton (@garrychilton) · `codex/garry-progress-export` · base `e4a1fd2`

**Garry Version 4 - Offer PDF, Excel and JSON from Export progress**

The pull request records the checkpoint hash. This change awaits teammate review.

## Behavior

Progress and To-do each keep one Export progress button. It opens the shared dialog. Selecting a format reads the current profile again under the existing workspace lock. Closing the dialog before making a choice leaves the workspace unchanged.

- PDF opens the browser print dialog for a separate, formatted report. Select Save as PDF.
- Excel downloads an XLSX workbook with Summary, Saved items, Tasks and Conversations sheets. User-entered text stays literal, including spreadsheet formula prefixes.
- JSON uses the existing filename and backup serializer. This is the file to keep for Restore backup.

The reports include saved next steps and conversation details. They exclude account identifiers, résumé text and outreach drafts. No new service, build step or package is required.

## Verification

- `node --check dist/app.mjs`, `node --check dist/progress-export.mjs` and `node --check dist/progress-workbook.mjs` passed.
- `node --test tests/*.test.mjs` passed. Three browser fixtures now support the existing Jobs class toggle that failed on the base branch.
- Checked the local demo on desktop and at 360px, including keyboard dismissal, Excel download, JSON export and the PDF report frame. Verified empty and populated workbooks with openpyxl and ZIP integrity checks.

## Teammate review

Check the final Save as PDF step in a desktop browser and the signed-in workflow with a test profile. No production account data is needed. Only merge after review.
