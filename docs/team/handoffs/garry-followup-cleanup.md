# Saved items and the account browser test

- Garry Chilton (@garrychilton) on `garry/followup-cleanup`
- Main base `f248eea61e6bfb2d2d457ec0807fd86cd82fe8e4` includes #230.
- Garry Version 14 - Remove obsolete saved-item navigation and fix the account browser test
- Prepared for review. See the pull request for the exact checkpoint and publication status.

## Changes

- Keep #187's early return through `navigate` with the saved ID. Remove the unreachable #186 handler that searched the board by its old markup. Linked tasks still open the correct item when titles repeat.
- Clarify #179 and #181 in the README. JSON replaces a workspace and preserves links. PDF and Excel can import selected records.
- Follow Contact details before preparing talking points (#102), open the job brief, expand filters and use the current tab labels. Check the note, practice, paging, refresh recovery and account isolation. Count only job RPCs as feed requests and keep network traffic local.
- The browser fixture reuses `resumeDocx` if signup requires a file (#222) and waits for the browser toggle before checking inline or dialog job briefs (#228). The branch skips its own automatic preview while retaining the existing build rule.

## Validation and compatibility

- `npm run build:account` with local fixture values and `npm test` passed on baseline and cleanup (543 each), and with all five compatible heads before and after cleanup (570 each).
- `node tests/account/synthetic-browser.mjs` passed at 1440 and 390 px alone and combined. The original test timed out at the missing direct talking-points button. The repaired test also passed with `--planner-only`.
- `node tests/account/progress-board-browser.mjs` and `node tests/account/planner-browser.mjs` passed. A separate simulated desktop-to-phone check preserved the linked item, note and stage in Standard and Hissy.
- #173 `1ac38eb` and #221 `47fad12` are independent. #222 `26f8ba3`, #228 `59afc4a` and #229 `80ed258` edit other parts of `dist/app.mjs`. Both merge orders preserve the same combined files.
- Drafts #172 `4ae5a6b` and #174 `c780dc8` (on #172) already conflict with current Jobs code. #175 superseded that UI. Keep the drafts separate. Their own job-reading and beta tests passed (6 and 8 respectively). No live database changes were exercised.
- No dependency on another PR. Real-account sync and physical device testing remain deferred. No private files are needed to resume.

## Size and efficiency

| Area | Added | Removed | Net |
| --- | ---: | ---: | ---: |
| Application | 0 | 12 | -12 |
| Tests | 76 | 19 | +57 |
| Documentation including this handoff | 34 | 1 | +33 |
| Branch preview configuration | 1 | 1 | 0 |

Local gzip level 9 for `dist/app.mjs` fell from 41,704 to 41,575 bytes. No changes to CSS, dependencies, requests, first-use assets or binary files.
