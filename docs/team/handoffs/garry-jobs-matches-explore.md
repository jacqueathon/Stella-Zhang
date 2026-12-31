# My matches, Explore jobs and the job brief

Garry Chilton (@garrychilton) · `garry/jobs-matches-explore` · Garry Version 12 - Redesign My matches, Explore jobs and the job brief

The branch starts from `main` at `f4680929aa6aaf0007a46afaf34eb0c043c114f9` (#227). See the pull request for the exact checkpoint SHA and review status.

## What changed

- Standard account views put the job title and employer first. My matches shows the skills behind a match or its existing match reason. Explore jobs shows an active filter count and a contextual Clear button.
- The job brief opens alongside the results on desktop and fills the screen on phones. Overview uses lines from the posting and separates skill mentions by whether they appear in the profile. An unlisted skill says nothing about ability. Short or incomplete postings may have no extractable responsibilities.
- View posting, Save job and the résumé, people and interview tools use the existing workflows. Details & sources retains the original content and controls. Closing the brief returns to the results.
- Keep the original ranking, employer data, archive, saved records and sync contracts. Hissy keeps its existing reader and layout. No migration or new service is required.

## Compatibility

Preserve Jobs tab spacing (#165), on-demand evidence (#175), saved-job navigation (#187), Hissy appearance and switching, full posting text (#201), matching and interview evidence (#220) and keyboard access on mobile (#227).

- #173 (`1ac38eb`), #221 (`47fad12`) and #222 (`26f8ba3`) gave identical files with this work first or last, both individually and as a group. #222 touches separate sections of `dist/app.mjs` and `dist/account/index.html`. No ordering dependency.
- Draft #172 (`4ae5a6b`) already conflicts with main in job-detail and job-path. Draft #174 (`c780dc8`) is clean on #172 and also conflicts in account.mjs and job-feed.css when compared directly with main. The conflict contents were unchanged with this work. [The V12 handoff](v12-demand.md) specifies that #175 replaced both. Keep these drafts out of the combined build. Their runtime combination with main remains untested.

## Validation and review

- `node --test tests/*.test.mjs` in clean snapshots passed on main (543), Jobs (550), the three compatible PRs (557) and those PRs plus Jobs (564).
- `node tests/account/progress-board-browser.mjs` and `node tests/account/planner-browser.mjs` passed, including narrow phones, saved-job focus, navigation, filters and reload.
- Local browser checks with fixture data covered both lists, desktop and phone briefs, source details, saving, keyboard focus and all three next steps. Ten Hissy screenshots matched the baseline byte for byte.
- For review, try opening a role from each list, switching to Details & sources, saving and reopening it from Progress. Try Escape and a narrow phone. Check that changing appearance retains the results. Recheck against any newer PR heads before integration.
