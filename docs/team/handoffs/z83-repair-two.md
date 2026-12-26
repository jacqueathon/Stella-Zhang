# Second private review pass

Based on #139 at 77b4e78. Manual SQL only. No worker, migration, production switch or schedule changes.

## Results

Of 214 remaining jobs, 111 received partial proposals with 127 exact excerpts. Of those jobs, 28 were high priority. The combined source audit found 528 of 528 proposals matched current source text (1,025 excerpts). Review context and omitted fields before making any decisions. Of 103 jobs without proposals, 51 have pending field issues, 17 have a non-draft origin, six need eligibility review and 29 require manual source inspection.

Of 187 ungrouped headlines without leads, 13 received publisher links with a matching headline and date and ten received index leads only. The 164 still without leads include six identity checks and four origin checks. Leave the separate 79 duplicate groupings alone. Review syndication, relevance, rights and employer identity before using any link. Multiple reports can describe the same development.

## Verification

Ran the manual SQL in ops/z83/repairs against the private suggestion table. Rechecked proposal evidence and grouped next steps, then compared draft and candidate digests to the pre-pass snapshot. All 5,935 drafts and 1,414 candidates were unchanged. Zero staged items and zero live rows. The web release ID remained null on main.

Recheck source freshness before any future decision. The SQL skips existing proposals. Keep reviewer input outside Git. No approvals or publication are part of this pass.
