# Shaun Version 79 | Per-event member networking consent

Branch xzacutionar/network-opt-in from 6c3f992. See PR for checkpoint. The isolated network_member_opt_in migration is already installed. No shared pilot switch, synthetic jobs, matching, dossier ranking or existing schedules are changed. The new hourly expiry task removes only expired member requests. Access expires at the earlier of 30 days or the end of the event's last Pacific day. Withdrawal deletes the row and blocks late results. It cannot recall data already sent to the worker.

Only the public programme, focus, skill, speaker index and a temporary lease ticket go to the paired Windows reviewer. Human review is an operator attestation. No training consent. Stop new work via update network_pilot.member_gate set enabled=false; withdrawals remain available. Use Jordan's private terminal instructions in collectors/network-worker/JORDAN_INSTRUCTIONS.md. No automatic processing.

Checks: node --test tests/*.test.mjs, four network Python suites, node collectors/network-operator/check-members.mjs with simulated auth and a stub cron registration. Live browser and Jordan's PC remain untested. No real member data used in tests.
