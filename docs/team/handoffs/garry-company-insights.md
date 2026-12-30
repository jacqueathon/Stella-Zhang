# Company Insights

Garry Chilton (@garrychilton) · `garry/company-insights` · base `f248eea61e6bfb2d2d457ec0807fd86cd82fe8e4`
Garry Version 18 - Personalize Company Insights and simplify employer briefs. The pull request records the final commit and review state.

## Standard workspace

Search the whole directory or expand Browse employers. Select an employer to open its own brief. Use Hiring, News and Interview prep to switch sections. Saving an employer uses its existing Progress record. Removal of an edited or linked item goes through Progress.

Signed-in recommendations reuse My matches, saved roles, profile signals and observed historical listings. Historical listings are labelled as past activity. The original picker still handles exact identities, retries and unavailable briefs. It remains the fallback and the Hissy interface.

## Review and validation

- Run `node --test tests/*.test.mjs`, `npm run build:account` and `node tests/account/company-insights-browser.mjs` with local test settings. The browser test covers keyboard, touch, rapid changes, themes, bookmark persistence and account isolation.
- Check Jobs → Company insights at desktop and mobile widths. Search with Browse closed, pick a result, save it, reopen it from Progress, then switch profiles. The saved list belongs to the active account.
- Reviewed alongside #222, #228, #229, #232 and #233. Keep the current matching index, the per-account history boundary and the exact saved-item route. No dependency on another branch. Drafts #172 and #174 already conflict with main and need separate reconciliation.

## Efficiency

Against main, application +894/−21 (net +873), tests +256/−0 (net +256), documentation +22/−0 (net +22).

Reuse the directory rows, matching index, job validity check and Progress writes. Consolidating the on-demand module removed a second download and duplicate row construction. Six saves or removals after browsing 96 employers avoided 576 row allocations and six extra full matching runs in the local comparison. No new dependency, backend endpoint or migration.
