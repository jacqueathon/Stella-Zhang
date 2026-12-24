# Shaun Version 65: source-verified résumés and private account vault (draft)

The source-fidelity validator is local, deterministic and deliberately conservative.
It permits the same words in the same experience entry (including reordering of bullets
and comma-separated skills). New claims, omissions, altered figures or changed
attribution require review; the user can save an unverified draft, but the built-in
copy/Word export requires fidelity. This does not prove that the original résumé is true.
To incorporate legitimate new evidence, update the original résumé and tailor again.

The proposed account vault is independent of Brian's ranking, scheduled collection,
career progress sync, questionnaire and event matching. It sends saved résumé text
and job versions to an owner-scoped table via the signed-in Supabase client. No
raw file, contacts, questionnaire, account tokens or private text goes to any LLM,
GitHub Actions or Jordan. Private content must never be committed or logged.

The account vault feature flag remains false. This is not a deployed migration.
Before release:
- In isolated staging, create a migration using Supabase CLI and the SQL proposal.
- Test anonymous denial; owner A can insert/read/update/delete only A, owner B cannot
  read or mutate A's row, owner identity cannot be reassigned. Verify direct requests
  with actual authenticated tokens, not service-role simulation alone.
- Test account switches, signout, two browsers, stale revision writes, source changes,
  invalid or oversize payloads, unavailable IndexedDB, offline/retry, old local records,
  concurrent career-progress sync and two tabs. Validate that a conflict retains
  copies and build a user-accessible compare/export/recovery flow before enabling.
- Confirm privacy notice/retention and deletion behaviour. Existing local-only documents
  are not transmitted until a disclosed save or explicit sync; new saves sync by default
  once enabled. Check account deletion and device recovery copies.
- Run full existing tests, matching and workflow regressions plus authenticated
  end-to-end scenarios. Do not enable the flag on live until all are verified.
- No live database, production deployment or scheduled workflow is changed by this draft.
