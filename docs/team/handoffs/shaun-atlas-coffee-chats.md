# Atlas.ai on-demand job networking

Shaun Version 18 on shaun/atlas-coffee-chats from main 6c5f001. Exact checkpoint in PR.

Open Jobs → Explore jobs or Live matches, or open a snapshot role. Choose Find managers & UCI alumni. Review the team guess and search LinkedIn or Brave's public web UI. Search sends only employer, optional team and search terms when followed. External pages may require sign-in. No API, remote results import or search-result storage. Confirm current employer, responsibility and school before using an alumni draft. Enter an external contact's first name manually.

The panel ranks up to six same-employer contacts from the current student's imported connections and the existing directory. Name normalisation can collide. Data can be stale. UCI education is not included in a standard Connections.csv. No invented contact details or automatic outreach. Editable drafts use local templates and are cleared on close. No changes to matching, Supabase or scheduled jobs.

Validation: node --check for changed modules and node --test tests/{core,job-feed,career-research,job-network}.test.mjs (25 passed). Local Chromium demo and mobile checks, simulated account feed, CSV contact isolation across accounts and clipboard fallback. External search results and production account data were not tested. Revert this PR to roll back.
