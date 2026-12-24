# Networking plans

This is an optional pilot. The A4 plan works with all switches off. No existing collector, workflow or matching code is required to run the worker.

1. A project owner reviews the curated public events, including webinar or seminar agendas and named speakers. One shared draft is generated for each distinct programme. The catalogue uses the eight researched records at this checkpoint. Pasted events remain local. This is a snapshot, with no new discovery schedule.
2. The instant A4 view uses the active dossier's profile fit, speaker ranking, introduction, itinerary and checklist. Users can print this immediately. A reviewed event note and panel question can be reused once enabled.
3. Only an explicit request for an upcoming, approved programme sends a focus code, a skill category and a speaker index. The worker sees that selection and public event facts with a temporary ticket. Only the requesting member sees their approved result in the app. Database owners can review drafts. Do not log requests. Deletion invalidates outstanding tickets. A changed profile hides mismatched results. Reopen the plan to refresh.

## Jordan's local checks

Use Python 3.10+, Ollama on loopback and qwen2.5:14b. From the repository or extracted bundle root run the following in PowerShell.

    py -3 -m unittest discover -s .\collectors\network-plan
    py -3 .\collectors\network-plan\nightly.py --smoke

The smoke check runs two synthetic examples. It never contacts Supabase. Stop here until separately authorised.

## Owner runbook for a future pilot

- Test in an isolated PostgreSQL 15+ sandbox with the existing pilot schema. Review staging.sql and apply once there. The optional check-db.mjs runs against an in-memory test database with stub authentication and @electric-sql/pglite installed separately. No deployment script imports it.
- In a repo checkout with Node 22+, run `node collectors/network-plan/catalog.mjs`. Inspect catalog.sql for source quality and event dates before loading into the sandbox. It stages shared work only for current and future programmes. Repeat on programme changes. Remove superseded keys and related plans after review.
- Before release, verify separate worker access and consent, restrict the dedicated Jordan account to events, review the existing pilot's other jobs and test sign-out and deletion with two synthetic accounts. The worker inherits the project URL in distributed-ai/pilot.py. Use a separate copy pointing only to the test project and check the destination before entering test credentials.
- The existing pilot master switch and the new plan gate both default off. An enabled Jordan event node is also required for claims. The client switch networkAIEnabled in dist/network-plan.mjs is false. Changing any gate requires a separate owner decision. Avoid enabling unrelated jobs. No live credentials are included.
- After authorisation only, run `py -3 .\collectors\network-plan\nightly.py --run` interactively. One run per night is a reasonable starting point. Each run stops on an empty queue, error, 100 claims or an hour between claims. No daemon or automatic startup. Claims expire after six minutes and have three attempts. A shared draft needs approval before a member can request a personal one, so that request may need another run.
- For a restricted reviewer, inspect the following in the database owner's console. Check every claim against the source and confirm the question suits the speaker and profile categories. Reject unsupported statements, invented credentials or personal details. Replace the placeholder only for a reviewed row.

```sql
select p.id, e.event, p.context, p.result
from hydra_ai_pilot.plans p join hydra_ai_pilot.plan_events e using(key)
where not p.approved and p.result is not null and e.ends >= current_date
and (p.expires is null or p.expires > now());

update hydra_ai_pilot.plans set approved=true
where id='<reviewed-uuid>' and result is not null and not approved;
```

For rejection clear the result for the selected ID and leave approval false. Inspect held items before any manual retry. Private access ends after 30 days or at the end of the event date (database calendar). Expired rows are removed on claim and matching member requests. Schedule and verify owner housekeeping before launch for periods when workers are offline. Use `delete from hydra_ai_pilot.plans where expires<=now()` and remove expired catalogue records to cascade their plans. Disabling the plan gate stops claims and submissions. Member deletion via the RPC remains available even with the gate off. A printed PDF is a separate local copy.
