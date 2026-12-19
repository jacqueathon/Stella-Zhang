# Shaun Version 23 - Simplify Atlas people searches and add profile icons

Branch `shaun/atlas-search-recovery`, PR #50. Builds on Shaun Version 22.

Removed the LinkedIn and Web shortcuts for all three categories. Guests can sign in or draft manually. Search results and contact rows use a decorative CSS silhouette because the search response has no verified photo. Individual profile links and draft actions remain available. No change to the API or credit accounting in this checkpoint.

Checked with Node tests and a local Chromium fixture at 1200, 375 and 320 px. Verify the three Search Atlas buttons, linked result, exhausted state and Prepare draft. Revert only the Version 23 commit to restore the old layout while retaining credit recovery.
