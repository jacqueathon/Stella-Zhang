# Lever completeness

Shaun (@xzacutionar) · shaun/lever-completeness from b30af59 · Version 11. See PR for SHA and status.

The introduction-only rows predate the merged Lever section parser. Recovered 69 longer descriptions in Supabase using the employer feeds, matching URL, ID, title, location and previous introduction. The remaining Lever posting supplied no extra sections. Original versions remain in career_feed.job_versions. Collection timestamps were preserved. Do not commit employer payloads.

The migration is already installed. The private repair table stores digest pairs only for the verified backfill. The trigger ignores an exact replay of the paired introduction over its matching full version. It permits changed introductions or title/location changes. This is temporary protection until all scheduled machines run the merged collector with v52 dependencies. Retire the trigger and its private function and table when old clients stop. An intentional exact reversion to the old intro will be ignored until then.

From collectors/hydrastack run node --test *.test.cjs (5 passed). Verified the current detail RPC under the authenticated role for six summer internships, compared all repaired current versions against their full hashes, and tested a legacy replay in a rolled-back transaction. No matching changes or conflicts.
