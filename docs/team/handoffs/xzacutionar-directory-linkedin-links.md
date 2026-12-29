# LinkedIn profiles for Priority contacts

Shaun (xzacutionar), branch `xzacutionar/directory-linkedin-links`. Based on `b1b1c4e8cdde0c1a92bbb44a0a039ee1d2033737`. See the pull request for the checkpoint SHA.

## Behaviour

The directory collector reads the same approved leadership pages and university programmes. It accepts direct personal LinkedIn links from structured Person data or a card containing the selected name and title. It keeps the original organisation or programme URL. Conflicting links, a profile shared by different identities within the run, and claims supported only by a discarded source are withheld. A publisher-supplied link does not establish a current job title, alumni status or hiring authority.

There are no new outbound collector requests, paid searches, LinkedIn crawls, new dependencies, workflows or model calls. Personal exports and account data are excluded. The 35-person page limit, 400-row batch, 256 KiB body limit, source policy, authentication checks and ranking are unchanged.

Network > Priority contacts and the conversation view show **LinkedIn profile** when the directory has a supported URL. Otherwise **Search LinkedIn** opens a name and organisation search only on click. Search results are never saved as a match. The first refresh may yield few or zero direct links. The existing directory had 164 published contacts at the read-only preflight on 29 December 2026. No existing profiles have been backfilled.

## Validation

- `python3 -B -m unittest discover -s collectors/directory` passed 15 tests.
- `node --test tests/{contacts,directory-publisher,job-network,network-lenses,network-map,network-plan,own-contacts,priority-directory}.test.mjs` passed 64 tests under Node 24.
- Checked the proposed constraint against 13 synthetic values with read-only PostgreSQL queries. No mismatches. No migration was applied.
- Offline fixtures exercised the publisher with a locally signed test identity and simulated database, plus the collector, validation, ranking and generated card and conversation HTML. The local Chromium executable was unavailable. Visual checks and a real publication remain outstanding.

## Release and verification

1. After approval, apply `supabase/migrations/20261229223500_priority_directory_linkedin.sql` first. Existing rows start with a null URL. No grant or RLS changes are needed.
2. Deploy only `priority-directory-publish` with the existing GitHub identity verification and gateway setting (`verify_jwt=false`). The client reads the new response header on the two existing rejection checks. Both still have to return 401. If either lacks the capability header or the extra fields would exceed the byte limit, the client warns and submits only the original fields. An over-limit base batch still fails. No retries after a failed write.
3. Merge the reviewed branch and confirm the site updates. The signed-in account fetch supports the old column list while the schema rolls out.
4. Preview **Public professional directory** on main with **publish** off. Check the logged profile count against total rows. Review contact attribution on public pages before enabling a manual write or relying on the normal scheduled run. This existing schedule publishes automatically. A preview does not suspend it.
5. After the next approved write, compare the submitted profile count with published coverage. Test a direct link and a search on desktop and mobile, and check the original source and date in each view. No new model or search credentials are required.

For a profile-aware refresh, an explicit null clears a link whose source no longer confirms it. A failed source that produces no record leaves the prior row and check date intact. A legacy batch without the new field leaves prior URLs unchanged. Missing or ambiguous evidence is an expected outcome. Use a separate review before adding any new source or enrichment service.

For rollback, revert the client and collector together and restore the previous publisher. Leave the nullable column in place. If needed, the existing `PRIORITY_DIRECTORY_PAUSED` switch pauses only this directory workflow.
