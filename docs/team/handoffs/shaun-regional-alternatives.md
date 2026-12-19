# Shaun Version 34 - Add regional H-1B history and direct job sources

Branch shaun/regional-alternatives based on abdcf7f804eb2f98a6b49fabc3e9b2fd7af4cc83. Checkpoint SHA in PR.

The existing job collector reads six verified Greenhouse boards from collector_sources every four hours. They provide employer listings independently of Indeed. No change to robots rules, external lead handling, credits, billing or matching. Supabase migration 20261219202301 is applied. Production run 50535051231 populated 142 distinct links with descriptions across all six boards.

Daily regional discovery independently checks John Broberg's MIT-licensed USCIS Employer Data Hub mirror at https://github.com/JohnBroberg/H-1B_Employer_Data_Hub. Initial revision cdd9bdce6c723e503a484ad4f2232b02c2f25f79. Only reviewed FY2024 to FY2026 files, potentially partial. Review later file layouts before extending the list. Revisions with fewer rows require manual review. Older snapshots remain private. A blocked primary feed can still report PARTIAL. Investigate if that persists.

Query public.regional_h1b_history with a server-side service role. One record per fiscal year, petitioner name and recognised OC/LA petitioner city. Use employer_key to find possible matches to regional_employer_review and verify identities before attributing history. Petitioner addresses may differ from worksites. Approvals include six petition categories, not unique people. Never sum them with certified LCAs or infer sponsorship of a current vacancy. No tax IDs or postcodes stored.

Twelve regional tests passed. Local live preview checked the three annual files, DOL Q4, UCI, two directories and two Indeed searches. Imported 9,603 regional records into Supabase and independently reconciled 34,595 approvals including 11,988 new employment approvals and 892 denials. Service-role replay inserted zero duplicates. Anonymous and signed-in clients have no view access.

After review and merge, check the next employer-discovery.yml run on main with save enabled for three current years. To roll back, revert this code and disable only the six newly added board tokens in collector_sources. Retain all historical records.
