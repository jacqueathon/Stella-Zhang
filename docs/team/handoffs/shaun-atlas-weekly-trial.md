# Shaun Version 26 - Give every Atlas user five searches per week

Branch shaun/atlas-weekly-trial from f66a3b7. Checkpoint SHA in PR.

Applied atlas_weekly_trial to HydraStack. Both people-search endpoints share one weekly allowance across all categories. Weeks start Monday 00:00 UTC. The shared pool remains capped at 900 outbound attempts per UTC calendar month. Existing monthly records are retained and distinct from the new weekly subjects. No scheduled job or automatic trial end date. No billing changes.

43 targeted Node tests passed. Rolled-back SQL tests covered isolation, five successes, failed release, duplicate settlement, weekly rollover, the year boundary and monthly exhaustion. Production readback showed five remaining with eight shared attempts. No provider calls during verification.

Merging updates the panel wording. Reverting the frontend alone will not change the quota. To end the trial deliberately restore monthly accounting via a reviewed forward migration and decide how to account for prior trial activity.
