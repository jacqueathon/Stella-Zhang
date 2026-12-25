# Jordan Version 2 | Networking topic phrase fix

Branch jordan/network-topic-phrases from bd35c3d. The topic rule in trial22.audit blocked "market research" on NVC Workshop 5, whose programme says "market and industry research". The rule now allows up to two joining words between the parts of a listed phrase. Workshop 4 is still blocked.

members.py imports the same audit, so this also changes which member drafts reach human review. It affects only the five listed phrases. No prompt, database, scheduling or website change. All four network suites passed (41 tests). No live run.
