# Ranked leads and industry shares

- Contributor: Jordan Cheng
- Task branch: `jordan/lead-ranking`, based on `origin/main` at `8fcde2e`
- Checkpoint: Jordan Version 27 - Rank network leads and show leads by industry

## Changes

- **Priority contacts** shows a rank and match level on every lead. Equal scores share a rank.
- **Leads by industry** shows the share and count for each industry and follows search and Saved only.
- `collectors/network-ranking` lets Jordan's local model rate public roles. A rating adds 8 or 14 points and appears under "Why this person".

## Decisions

- Contacts a student added used to come first. They now join the ranked list with 30 extra points.
- Directory leads were labelled by job function or source. They now use the employer's industry, from a reviewed list in `dist/lead-ranking.mjs`, in the panel and the mind map. The AI's industry is used only for employers not on that list. Others show as Not classified.
- The demo ranks its six contacts with the same rules as accounts.
- Match levels: Strong is 45 points or more, Good is 22 or more. They describe overlap, not the chance of a reply or job.

## Remaining

- No database change. Not tested with a real account.

## First ratings, 28 December 2026

Jordan ran `qwen4-abliterated:q4` on his PC. It passed the seven checks and rated 80 roles. Review changed one score: marketing for Edwards' Talent Acquisition Professional, from 3 to 0. The model is cautious and rated some relevant roles low, such as Investment Analyst for finance and Chief Communications Officer for marketing. A low rating adds nothing and never lowers a lead.
