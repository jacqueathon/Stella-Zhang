# Jobs tab spacing

Garry (`garrychilton`) · `codex/garry-jobs-tab-spacing` · based on `e4a1fd2`

Checkpoint **Garry Version 3 - Space Jobs tabs and separate the search form**. See the pull request for the commit hash and review status.

The signed-in Jobs header and search controls now use `dist/account/menu.css` so that their layout survives a failed request for `dist/job-feed.css`. Blocking that stylesheet locally reproduced the touching tabs and search row. The original cause on the reported device is unconfirmed. The results list still uses the feed stylesheet.

## Checks

- `node --test tests/jobs-nav.test.mjs tests/job-feed.test.mjs tests/job-detail.test.mjs` passed all 13 tests.
- `node --test tests/*.test.mjs` passed 347 of 350 on both this change and an unchanged export of `e4a1fd2`. The same three tests in dashboard history, profile switching and workspace backup fail at `dist/app.mjs:340` on `classList.toggle`.
- In local Chrome with a synthetic account, checked 13 widths from 320 to 1440 px with and without the feed stylesheet. The five tabs had gaps of at least 10 px, the form began 41 px below the last tab, and More filters opened without horizontal overflow. Checked Search, Clear and keyboard navigation across all five tabs.

## Teammate review

Open Jobs → Explore jobs on desktop and phone. Check the tab spacing, the separation above Role or company and the expanded filters. Merge after review. No account data or production settings changed.
