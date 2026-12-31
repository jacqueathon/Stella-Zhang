# Networking contact journey

Shaun Version 204 on `xzacutionar/networking-contact-journey` started at `1fcddd79`. The PR records the exact checkpoint. This is a preview with separate operator steps. No live release, imported contacts, event data, workflows or model settings are included in this commit.

## What changes

- Only the signed-in Hissy directory gets the six-card shortlist, expandable match evidence, shortcuts for practitioners and direct profiles, and progressive loading. Search, the industry panel and the map use every matching row. Standard retains the existing layout.
- Search includes roles, fields, sources' topics and places. A job in both Saved and My matches earns one employer credit. An online lead has no warm relationship credit. Drafts use the listed role. Users review and send their own notes.
- Jobs and Radar can use public references, manual contacts and corrected local imports. Social Capital uses saved and matched employers in the signed-in workspace. It counts known connections separately from public leads. Clear, sign-out and account changes discard imports and invalidate pending file reads. No new lookup, messaging or AI job runs automatically.
- The optional table accepts manually reviewed public sources. Self-reported roles can appear in Priority contacts. Dated interviews only appear in Discover people and never establish employment today. A source linking a profile does not verify that the profile still works. The directory and past UCI programmes remain usable if the new table is absent.

## Validation

- 519 existing Node checks passed across the 70 dashboard, networking, matching, jobs, account, progress and event test files. Three click fixtures now supply the browser event path required by the existing menu listener.
- `node --test tests/{network-accuracy,directory-publisher,reviewed-people}.test.mjs` passed 19 checks. The two commands `python3 -B -m unittest discover -s collectors/directory` and `python3 -B -m unittest discover -s collectors/networking_v2` passed 15 and 20 checks respectively.
- `node tests/account/network-journey-browser.mjs` passed five offline Chromium scenarios including a missing reviews table. Both themes ran at 390 and 1360 pixels. `node tests/account/synthetic-browser.mjs` passed both widths with local fixtures. A separate synthetic import test verified Radar and Jobs, clearing and absence of imported identity in storage and outgoing RPCs.
- The Jobs browser test on main assumes the old Jobs button and lacks the Radar RPC fixtures. With the current menu selectors and those fixtures it passed both themes at both widths. In a separate integration copy with #247 at `f1103ebd`, Jobs, Networking and synthetic account tests passed with that branch's navigation fixtures. Git flags adjacent lines inside `networkPage`. Keep #247's Events heading condition and this branch's `rankedJobs:networkTargets()`. No changes to #247 are included.
- In isolated PostgreSQL (PGlite), both directory migrations preserved existing data. Tested the generated insert, malformed and duplicate rows, role permissions, withdrawal, future checks, expiry and the five-year limit. No private records are in the fixtures.

## Release after approval

1. Check migration history first. If still outstanding, apply only the nullable LinkedIn migration and deploy the already merged `priority-directory-publish` as described in [the directory handoff](xzacutionar-directory-linkedin-links.md). Retain the existing GitHub identity checks. This upgrade alone cannot restore links absent from a source.
2. Apply `supabase/migrations/20261231084900_networking_reviewed_profiles.sql` separately. It creates an empty table. Only authenticated users can read published, in-date rows. Clients cannot edit the shared records.
3. Keep the independent review JSON outside the repository. An operator must check the exact public profile attribution, role, employer, source date and link. Use no guessed URLs or user exports. Run `node collectors/networking_v2/prepare-reviewed.mjs PRIVATE_FILE` for a local count. The optional `--sql` emits a single insert for private review. Its hex payload contains the records. Never log it, place it in a PR or run it automatically. Execute only the reviewed statement as the database owner after approval. The insert fails on duplicate IDs or profiles.
4. Check published counts by kind, confirm that signed-out reads fail and use a signed-in test account to check direct links, evidence and dates. The first private batch has 12 self-reported profiles and ten interviews at 13 distinct employers. It is a starter set. No live coverage claim is implied. Recheck before 180 days or let records expire. Interviews also age out after five years. A withdrawal sets published to false for the reviewed ID.
5. Review the preview before merging. Roll back the website independently. The optional table can remain empty or have publication withdrawn. Do not drop shared data or change collector schedules.
