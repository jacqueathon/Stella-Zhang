# Jobs beta launch notes

Shaun · xzacutionar/v11-beta-launch · stacked on PR #172 at 4ae5a6b. PR #173 tracks the installed private schema. Migrations 20261227231145 and 20261227232810 are already installed. Their initial defaults do not reflect the hosted project. Both shared server flags were active when checked on 1 January 2027. Do not replay these migrations or change the shared settings during integration. The browser switch stays off.

The first release uses editor-written guidance for selected active listings. A skill already matched by the Jobs UI can add one local prompt. There is no access to private benchmarks, résumé payloads or external models. Consumer reads use the role RPC and existing V11 consent. Turning off V11 also removes saved personal V11 drafts through the existing consent cascade. Confirm the current consent scope, active readers and draft retention before considering release.

## Before release

1. Review each card against its posting. Only owner SQL can inspect or approve. Reject company claims the posting does not support. Keep all benchmark material private.
2. Run the five jobs suites and job-beta.test.mjs. In an isolated Supabase environment run the SQL printed by python ops/z11/test.py | python ops/z11/check-role.py using the files from PR #173 and this branch together.
3. Use an isolated preview with v11Enabled true and synthetic accounts. Confirm opt-in, role selection, brief opening, account switching, withdrawal, failed RPC, closed job, forecast, Apply now and contacts. Confirm ordinary jobs work without the RPC. Never toggle production for preview tests.
4. Only after sign-off, enable the frontend switch in dist/job-reading.mjs and update the disabled-default test for the release. The integrated browser test checks the disabled state in both themes. Published job overviews take priority over a beta reading. PR #173 contains source for the prerequisite SQL. No database migrations should run on deployment.
5. Approve each chosen immutable ID separately using z11_private.release_role with an actual reviewer name. Check true for each call. Confirm the final list, the current server state and explicit launch approval. The browser respects the database switches. Do not automatically approve new records.

## Operator checks

    select d.id,d.employer,d.title,l.url,d.context,d.strategy,d.question,d.expires_at
    from z11_private.live_cards d join career_feed.listings l on l.id=d.listing_id
    order by d.employer;

    select count(*) from z11_private.live_cards d join z11_private.role_release a on a.card_id=d.id;

For browser rollback, turn off v11Enabled and rebuild. Keep shared server settings unchanged. Existing open tabs can retain approved content for up to five minutes. Remove a single approval from role_release by card_id to withdraw it. Unreleased and expired cards are hidden. The seven-day expiry is a serving limit. No scheduled deletion is installed. Review retained drafts before renewing.
