# V4.5 member networking

Shaun Version 224 on `xzacutionar/network-role-contacts-v45` started from main `15c78a4`. See the pull request for the checkpoint hash. This change is independent of the review pilot, card spacing work and networking worker branches.

## Access and release

The live HydraStack database has migration `20270102064129`. The schema file installs an empty directory. The separately authorised, one-time import reconciled 116 records by batch digest and mapped the 19 historical job references to exact posting URLs. No profile data or import payload is included here. The private review schema, original decisions, evidence and holds are unchanged.

The read model contains professional display fields and matching metadata. All signed-in, non-anonymous customers with a workspace can read the entire enabled, unexpired set. It is separate from the raw review table. No client can write to the new table. The app reads once per signed-in dashboard, checks session ownership before and after loading, and keeps the other directory sources available on failure. There is no guest reader, scheduled refresh, model call or paid search.

Of 116 rows, 115 were enabled. One same-source speaker with a conflicting title remains available as a past appearance only. Executives can be found for company research. Only the 45 non-executive additions can generate vacancy suggestions. Match labels describe possible department managers, alumni, colleagues or recruiters. They do not establish vacancy ownership. The 11 profiles without individual timestamps retain a null review date, exact job scope and a 30-day access cutoff from export. The other 104 enabled rows expire at the original review deadline. Recheck before extending any access. To withdraw a row set its enabled flag to false using authorised database access. Refresh the workspace to discard loaded cards. To disable the optional source as a whole revoke the table's authenticated SELECT grant. Existing contacts, saves and review records need no rewrite.

## Verification

- `node --test tests/*.test.mjs` passed 737 checks. `npm run build:account` passed on a disposable build with fixture settings.
- `node tests/account/network-journey-browser.mjs` passed six offline Chromium scenarios across both themes at 390 and 1360 pixels, including missing sources. A separate isolated browser replay using the member projection returned 296 contacts in both themes at both widths, up from 181.
- Actual role checks denied the private table to all four client roles. The projected member read returned 115 rows. Anonymous sign-ins and missing workspaces returned zero. Other client roles lacked read grants. Withdrawal, expiry, incomplete batches and repeat import were exercised in disposable PostgreSQL.
- The 30-employer replay of the 120 historical postings added 24 with suggestions, including 5 possible managers, 4 alumni results from one graduate, 9 peers and 6 recruiting contacts. Both job contact views matched the archived V4.5 selection. These figures measure coverage of the sample. No placement or reply outcomes were tested.

After deployment, check the signed-in Network directory and a job with a relevant contact. Counts may change with expiry, directory refreshes and a member's own saved contacts.
