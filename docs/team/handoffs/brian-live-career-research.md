# On-demand career research

Brian Uong (`Brian-Uong`) · branch `brian/live-career-research` · base `e3c4798`. Checkpoint `Brian Version 10 - Add on-demand job research`. See the pull request for the commit hash. No recurring automation, VM, API key or database migration is required.

## Search flow

The signed-in dashboard offers **Find matching jobs**. Until clicked, it makes no job-board requests. It loads the bundled Python-trained projection, reads ten public Greenhouse boards, ranks titles against the current workspace in the browser and checks up to 15 individual posting records. It reranks using posting text, returning up to six results, at most two per company. Only board names and job IDs go into employer requests. The profile stays in the tab. Existing jobs and ATLAS company research remain dated snapshots.

The matching engine is latent semantic analysis with TF-IDF and a 40-dimensional truncated SVD, plus title, skills, focus, location and career-stage signals. Graduation is a career-stage hint, not an eligibility check. The model learns term associations from job descriptions. It does not use a generative API, predict hiring decisions or crawl the entire web. The first model used 2,000 published openings. Live searches fetch current records independently of the training date.

The search checks HTTPS host, employer board, job ID, URL, title and published/deadline dates where present. It excludes unconfirmed candidates, lists source gaps, and displays dates and match reasons. Availability means present on the employer board at lookup, not that an application can still be submitted. Coverage is limited to the configured employers. A title-first shortlist can miss roles whose relevant skills appear only in their descriptions.

## Run on demand

Use Python 3.11 with `python -m pip install -r research/requirements.txt` and Node 22+ from the repository root. The static website only needs the committed model and JS at runtime. For a VM later, install the same dependencies and invoke the CLI for each request. No recurring process is needed.

- `python -m research.refresh` fetches public employer boards, trains the projection and writes `dist/career-model.json` plus an ignored self-contained `dist/research-preview.html`. Open the preview and click **Find matching jobs** for a fresh browser search. Use `--offline` to rebuild from recent board data.
- `python -m research.recommend` accepts a JSON object on stdin with career_goal, career_focus, skills, preferred_location and graduation_month. It scores the full cached description set using the shared Node scorer and rechecks shortlisted postings live. The CLI can return different results from the browser's lighter title-first search. It never needs a customer database credential. Do not log real customer inputs.
- Python caches public boards for six hours, retains failed boards for at most 24 hours with explicit status, and drops withdrawn jobs on a successful refresh. Use HYDRA_CACHE for a different writable cache directory. The browser always requests current board data when clicked.

## Validation

- `node --test tests/*.test.mjs` passed 101 tests. `python -m unittest research.test_boards` passed two.
- `node tests/account/synthetic-browser.mjs` passed in headless Chrome at 1440×900 and 390×844 with a synthetic account and mock employer responses. Set `PLAYWRIGHT_CHANNEL=chrome` to use installed Chrome and `PLAYWRIGHT_MODULE_URL` to point to Playwright if installed outside the project. The test verifies zero employer requests before the click, ten board requests afterward and the individual posting check.
- `python -m research.refresh --offline` rebuilt the model from 2,000 recent listings across ten boards. With an example business analyst profile, the JavaScript search and Python CLI each returned six live matches with zero unconfirmed postings. The standalone browser preview returned different roles for analyst and marketing profiles.
- Before rollout, confirm the hosted customer page can reach `boards-api.greenhouse.io`. Production was not changed or tested with this branch.
