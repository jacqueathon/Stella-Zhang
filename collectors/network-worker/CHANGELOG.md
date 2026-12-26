# Networking operator changes

## Standing development handover | 24 December 2026

Jordan owns Networking AI development and experiments. Use main for current instructions. The initial synthetic batch is finite. The paired device no longer requires periodic renewal. No scheduler change.

## V2.2 | 24 December 2026

TRIAL22 adds operator-approved synthetic reporting and independent checks. The offline baseline is complete. No change to scheduling.

## V2.1 | 24 December 2026

Adds a manual GitHub assignment inbox and approval procedure. The first assignment reuses V2.0 offline readiness. There is no executable change, automated polling or change to any existing task.

## V2.0 | df19987

Introduced local readiness, optional scheduling and development reporting. Only offline checks are in scope for Operator Mode.

## V73 | 7790776

Updated draft prompts and independent smoke reporting.

## Checker in nightly evaluation | 25 December 2026

Nightly evaluation now applies the same fixed rules, checker and base prompt as the live drafting tool. Scores from earlier versions are not comparable. See docs/team/handoffs/network-reviewer-lab.md.

## Daily run | 26 December 2026

- Each day uses new generation seeds, shared by both batches. Before this, unchanged prompts gave nearly the same drafts every night.
- Adaptive now rotates topic, audience and concise by day. A variant must pass three more drafts than the control before review is suggested.
- `worker.py scheduled` runs without a window, writes latest.log and retries twice, ten minutes apart. Jordan uses it from one daily Windows task at 09:00 in place of the 15-minute ScheduleV2.ps1 task. Install only one of them.
