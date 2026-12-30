# Career history in My matches

Garry Chilton (@garrychilton) · `garry/resume-career-matching` · Garry Version 13 - Use résumé career history in live job matching

Based on main `f4680929aa6aaf0007a46afaf34eb0c043c114f9` (#227). See the PR for the final checkpoint SHA, current checks and merge order.

## Behavior

Only a signed-in live job search reads the owner's years worked, top industry, industry history and prior titles from the optional `customer_insights` table introduced by #222. No join, write, new table or UI change. The regular workspace is still the source of current goals and skills. The reader uses the signed-in client, owner filter, session generation and search abort signal. A missing migration, no résumé, questionnaire alone, failed read or inactive account leaves ranking unchanged.

#220 still selects and verifies the shortlist. The optional adjustment only applies to already relevant, eligible-for-ranking results after verification. It uses the existing semantic projection alongside specific previous role terms, the strongest matching industry, transferable experience and explicit general years. It adds up to 3.25 points, never rejects a job and does not infer time using a specific tool. The weights are a design choice to evaluate with students. The scorer is private to the search and profile instance. No history in profile storage, job payloads, cards or employer requests. Network and prep tools that consume the live jobs can see the updated ordering.

## Compatibility and review

- #222 (`26f8ba3`) supplies the original scanner, account write and owner-only read policy. Leave its deployment and disclosure checks in place. Either change can merge first. Until the table exists, searches fall back to profile-only results. No backfill or migration here.
- Preserve #220 (`3f3d856`) matching, interview evidence and board limits, #227 navigation, archived jobs, and the existing signed-in account integrations. Review shared dashboard and ranking paths alongside the Jobs redesign (`59afc4a`).
- Check #173 (`1ac38eb`) and #221 (`47fad12`) independently and together with #222. The V12 handoff records the replacement of drafts #172 (`4ae5a6b`) and #174 (`c780dc8`). Their existing conflicts on main remain separate. Keep that stack out of deployment.

## Verification

Ran `node --test tests/career-history.test.mjs` with privacy, ranking, stage, transfer, fallback and cancellation cases. A local Chrome check used fake accounts and board responses to exercise the signed-in search, an absent table and a later refresh without history. Use `node --test tests/*.test.mjs` and `npm run build:account` in clean snapshots. Final combined results are recorded on the PR. No production data or deployment. Verify owner isolation and query timing against a migrated staging project before rollout.
