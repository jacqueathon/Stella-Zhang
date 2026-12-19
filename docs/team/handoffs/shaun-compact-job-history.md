# Storage for historical job observations

Shaun Version 15 · shaun/compact-job-history · base e8acb90

The two migrations are already applied in the shared Supabase project. Record them in source control. Do not manually replay them there. Apply separately in version order on databases with the original snapshot schema. They need an exclusive table lock, so use an idle period. The first compares both directions using EXCEPT ALL before commit. The second repacks the table after the old row versions are eligible for removal.

Continue reading and inserting via public.job_snapshots with the collector role. This is now a security-invoker view with an insert trigger. The private observations table retains the original IDs, run/job uniqueness, foreign keys and observation times. Its state reference identifies a specific job and exact field values. A repeated state reuses stored data, including when it recurs after a change. Concurrent first inserts can store equivalent states separately without merging observations. No retention window or daily sampling applies. The interface supports SELECT and ordinary INSERT. Direct table management, upsert, and automatic relationship discovery should not be assumed to work on the view.

For forecasting use observed_at and run_id for ordering and coverage, not state_id. Join collector_runs for successful coverage. The absence of a snapshot is not proof a job closed or a person was hired. Runs with zero selected jobs may be absent. Keep raw descriptions and revisions in career_feed.job_versions.

Validation on PostgreSQL 17.12 included repeated states, changed fields, NULLs, default values and duplicate rejection. The live data matched before and after compaction. A rolled-back insert as service_role succeeded. Check the first post-migration cloud collection for REST compatibility and compare its saved count to observations for those run IDs.
