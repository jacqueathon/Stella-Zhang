# Hydra Stack

**A student career planning workspace that connects opportunities, people and practical next steps.**

Hydra Stack helps students organize the work behind a career search: understanding their strengths, researching employers, finding relevant people, preparing conversations and following through. It brings those activities together with a personal to-do list so that an interesting opportunity can become a concrete action.

Developed by the **Stella Zhang team**, the project combines ideas and research from Zal Career Command, ATLAS.ai and Brian Uong's BDashh. The public homepage introduces the business and leads into customer accounts. A separate interactive demo contains three fictional student workspaces.

[Open HydraStack](https://hydrastack.vercel.app/) · [Explore the demo](https://hydrastack.vercel.app/demo/) · [Contribution guide](CONTRIBUTING.md) · [Source acknowledgements](THIRD-PARTY-NOTICES.md)

## Homepage and account entry

`/` is the customer-facing homepage, with feature explanations, FAQs and account calls to action. It follows the existing Career Atlas cover: slate surfaces, editorial typography, thin rules, numbered rows and Freezing Blue accents. **Start your workspace** opens `/account/?view=signup`; **Sign in** opens `/account/`. The homepage is static HTML and remains useful without JavaScript; a small module reuses the product's terrain renderer for a labelled, keyboard-accessible illustrative skill comparison. No demo profile or browser workspace is initialized just by visiting the homepage.

Customer accounts require the public service configuration and matching-field migration described in [customer accounts](docs/customer-accounts.md). If that service is unavailable, account entry offers a route back to the homepage or the demo. After confirmation, customers enter a name, career goal, focus and skills; preferred location, graduation month and next step are optional. These workspace fields sync to the account and inform the same transparent job ranking used in the demo. Tasks, saved opportunities and application progress automatically sync for signed-in customers by default. Customers can pause sync on a device; the demo and imported files remain local.

## Explore the demo

Open `/demo/`, choose a student, review their profile and select **Show my recommendations**. Moving the demo to this route preserves existing browser progress on the same site origin.

| Demo profile | Starting focus | Example skills |
| --- | --- | --- |
| Alex Rivera | Marketing & growth | Marketing, campaigns, Excel, customer insights |
| Maya Chen | Data & analytics | Python, SQL, Tableau, statistics |
| Jordan Brooks | Finance & business | Finance, Excel, forecasting, financial modelling |

Each profile has its own saved progress in the current browser. Use **Switch student profile** to explore a different path. Selecting a profile does not create an account.

A typical session:

1. **Set your direction.** Edit skills, career focus, preferred location and graduation month in **My profile**.
2. **Explore opportunities.** Review job suggestions and company evidence in **Jobs & companies**, then check original sources.
3. **Prepare a conversation.** Find a relevant contact in **My network**, personalize a draft and record a conversation plan.
4. **Choose your next action.** Save a lead, add a task with a deadline and decide what to work on today.
5. **Track what happened.** Update progress after taking action, complete tasks and export a copy of your workspace.

## What you can do

| Workspace area | Features |
| --- | --- |
| **For you** | See profile-based job suggestions, potential contacts, company insights, saved-opportunity and meeting counts, and the next three open tasks. |
| **Jobs & companies** | Search roles, filter by location or saved status, inspect skill overlap and eligibility notes, and save leads. The company tab presents ATLAS.ai assessments with source evidence, counterevidence, forecasts and suggested research steps. |
| **My network** | Explore priority contacts and LinkedIn links as cards or as an interactive **Mind map** (you at the centre, branches by industry): hover a person for their name, title, industry, company, location and LinkedIn URL; click to expand their lead card; drag nodes, which push each other aside, or drop an industry in the trash to hide it until **Replay / Reset**.  edit and copy connection/follow-up drafts, browse event snapshots, and use mentorship preparation guidance. **Social Capital** reads a LinkedIn Connections.csv (or the full export .zip) on-device, maps reach by industry, shows hiring-capable contacts and who you know at companies hiring for you. Data stays in memory only; a sample network is built in. Create or edit personal conversation plans. |
| **To-do list** | Review tasks by due date and search by task, saved item or employer. Use **Details** to set a deadline, priority or link. **Add to To-do** in Progress turns a next-step note into an editable task. Completing it leaves the saved item and its stage unchanged. |
| **My progress** | Organize saved jobs, people, companies and events into Saved, In progress, Waiting and Completed stages. Record next-step notes, self-reported referral status and conversation plans. Export a PDF report, Excel workbook or restorable JSON backup. |
| **My profile** | Edit the demo student's background, goals, skills and availability. Paste résumé notes or import a plain-text résumé, and reset that profile when needed. |

Outreach drafts are prepared for you to review and copy. The app does not send messages, submit applications, register for events or book meetings.

## How it works

Hydra Stack is a static application. HTML, CSS, JavaScript modules and bundled research files are served to the browser, where the interface, matching rules and workspace state run. The demo is browser-only. The separate [customer workspace](docs/customer-accounts.md) uses Supabase Auth and Postgres when configured.

### Interface

The Career Atlas interface uses Ghost White reading surfaces, Cool Gray structure and Freezing Blue selections. Six labelled destination icons identify the overview, jobs, network, tasks, progress board and profile; desktop counts reflect saved leads, open tasks and listed skills. On smaller screens, all six destinations remain in a fixed bottom bar with larger touch targets and compact labels. The overview puts opportunities beside the next open tasks; saved progress cards show their next-step notes. Detail dialogs become full-screen on mobile. Page and panel transitions respect the device’s reduced-motion preference. The demo and customer entry page keep separate account and storage behavior.

### On-demand assistance for signed-in students

| Section | What the student can do |
| --- | --- |
| For you | Explore related career paths and choose a practice project. |
| My workspace | Find skills mentioned in experience or a pasted résumé excerpt, then select which ones to add. |
| Jobs | Compare a pasted job description, prepare for an individual role or compare recurring skills across current matches. |
| Companies | Search dated ATLAS evidence by topic or profile and inspect the source and its limitations. |
| Network | Find contacts by area of work and employer context. Prepare questions and optional editable outreach drafts. |
| To-do and Progress | Prioritize existing tasks and review suggestions based on goals, saved leads and practice projects. |

The browser loads a Python-trained semantic model on demand. It combines similarity with direct keyword matches. The practice library, skill vocabulary and conversation templates are curated. Nothing sends messages, applies to jobs or changes task status automatically. Pasted comparison text stays in the current tab. See the [student tools handoff](docs/team/handoffs/brian-student-job-preferences.md) for coverage and rollout.

### Profile-based matching

Signed-in customers can open **Jobs → Live matches** or use the shortcut on **For you**. Choose **Find matching jobs** to check ten employer boards and **Refresh matches** for a fresh lookup. Editing preferences from Jobs returns to the same section. Searches run only on request. The browser uses a Python-trained model to rank openings, then checks each shortlisted job against its employer record. No search API key is needed. See [on-demand research](docs/team/handoffs/brian-live-career-research.md) for training and the CLI.

**Jobs → Explore jobs** searches listings from the [separate employer collector](collectors/hydrastack/README.md) by title, employer and location. The tab reloads stored listings every four hours while visible. A refresh reads the database without triggering an employer crawl. Submitted filters and the current page stay in memory until a reload or sign-out. Open **Job details** to review the collected text, then choose **Prepare for this role** for a local profile comparison. The last observation describes collection time. Confirm availability and requirements with the employer.

Students can choose from 25 focuses or enter a custom field, add target roles and industries, describe their studies and projects, and indicate timing, work arrangement, opportunity type and preferred locations. Matching uses these as preferences. Start dates and graduation eligibility still need confirmation with the employer. See [account setup](docs/customer-accounts.md) for database requirements.

The demo and archived job suggestions use transparent rules in [`dist/core.mjs`](dist/core.mjs). Customer inputs are saved in Supabase and mapped to the same ranking profile. Previously created accounts need to add skills and focus to personalize their results. The ranking considers:

- Overlap between the profile's skills and a job's tags.
- Career-focus alignment and preferred region.
- Stated start timing and a role-specific graduation-window check where implemented.

The interface explains relevant skill overlaps and surfaces eligibility cautions. Rankings help prioritize research and cannot establish hiring probability or eligibility. Demo résumé notes remain for reference only. Signed-in students can request a comparison using their saved experience and optional pasted text.

Suggested contacts prioritize employers appearing among the student's top-ranked roles. Connection and follow-up drafts use templates populated from the selected profile and contact information. No live language model or paid AI API is called by the app.

### Company insights and research

[`dist/data.mjs`](dist/data.mjs) contains the demo profiles and attributed job, recruiter and event snapshots. [`dist/atlas-data.json`](dist/atlas-data.json) contains the archived ATLAS.ai C05 company research, loaded by the browser.

Company detail views bring together assessments, supporting evidence, counterevidence and recorded forecasts. The original ATLAS reference profile is shown in the interface; those archived assessments are not recalculated for the selected student.

These datasets are bundled with the app, not refreshed from live job boards. Check each record's source and date before relying on a vacancy, event, recruiter role, sponsorship statement or forecast. Reloading the page does not perform new research.

### Tasks and saved progress

Open **Restore backup** on My progress to review a HydraStack file up to 10 MB. A text-based PDF report or an Excel workbook (`.xlsx`) can add saved items, tasks and conversation plans for the same profile name. Select the groups to import. The review shows duplicate and unmatched counts. Reports omit private drafts, record IDs and external job URLs, so some entries cannot be recovered. Keep the JSON backup for a full replacement. Signed-in restores pause sync on this device.

Workspace state contains the profile, saved leads, conversation plans, outreach drafts, tasks and onboarding status. Changes are stored in IndexedDB under a separate key for each persona. The app reads an existing `localStorage` workspace, such as `hydra-stack-demo-v1:alex`, until that profile first saves to IndexedDB. Browser tabs running this version share the latest committed state.

- Tasks are ordered with open items first, then by due date and priority. Undated tasks follow dated ones. Today and overdue labels use the device's local calendar.
- Existing workspaces without tasks start with an empty task list while keeping their other progress.
- **Export progress** on My progress or To-do opens a format picker. Reports cover the active profile's saved items, tasks and conversation plans across all filters. All three formats are prepared in the browser.
  - **PDF report** opens a printable report. Choose **Save as PDF** in the print dialog.
  - **Excel workbook** downloads an `.xlsx` workbook with separate sheets for the summary, saved items, tasks and conversations.
  - **JSON backup** downloads the workspace backup, including private profile details and drafts. Keep this file private. Only JSON can replace the entire workspace and preserve links between tasks and saved items. PDF and Excel reports can add selected items to the workspace. To restore a demo profile, select its JSON file in My progress, review the preview and confirm the replacement.
- **Reset this demo profile** clears that profile's edits and progress after confirmation; the other profiles remain unchanged.
- If browser storage cannot be written, changes remain in memory for that session and the app displays a warning to export before closing.

Storage belongs to the browser and site address. A local preview, the Vercel demo and a separate ChatGPT Site do not share progress. Clearing site data or changing browsers/devices can make saved work unavailable. The demo profiles are not authenticated accounts, and their storage is not a privacy boundary on a shared browser.

## Technology and repository layout

The app uses native browser APIs and ES modules, with no frontend framework. The demo runs directly from source. Customer mode adds a pinned Supabase browser SDK through an optional static build. Node.js runs the automated tests; Python is one option for serving the static files locally.

| File or directory | Responsibility |
| --- | --- |
| [`dist/index.html`](dist/index.html), [`dist/home.css`](dist/home.css), [`dist/home.mjs`](dist/home.mjs) | Business homepage, responsive Atlas presentation and interactive illustrative skill comparison. |
| [`dist/demo/index.html`](dist/demo/index.html) | Demo entry point, with asset URLs rooted at the site origin. |
| [`dist/app.mjs`](dist/app.mjs) | Navigation, page rendering, dialogs, event handling, profile persistence and exports. |
| [`dist/core.mjs`](dist/core.mjs) | Matching, eligibility notes, draft templates, state helpers and text/URL safeguards. |
| [`dist/workspace-backup.mjs`](dist/workspace-backup.mjs) | JSON export, backup validation and profile-specific storage writes. |
| [`dist/tasks.mjs`](dist/tasks.mjs) | Task validation, normalization, updates, filtering, sorting and counts. |
| [`dist/todo-list.mjs`](dist/todo-list.mjs) and [styles](dist/todo-list.css) | To-do filters, date groups, quick entry and saved item links. |
| [`dist/tasks-view.mjs`](dist/tasks-view.mjs) | Task forms, task rows and the home dashboard preview. |
| [`dist/data.mjs`](dist/data.mjs) and [`dist/atlas-data.json`](dist/atlas-data.json) | Bundled demo data and attributed research snapshots. |
| [`dist/style.css`](dist/style.css), [`dist/theme.css`](dist/theme.css), [`dist/cobalt-ice.css`](dist/cobalt-ice.css) | Base component styles, shared Cobalt & Ice color tokens, and the responsive presentation layer. Feature styles load before the theme overrides. |
| [`dist/company-logos.mjs`](dist/company-logos.mjs) | Employer-domain logo mapping and initials fallback. |
| [`tests/`](tests/) | Node tests for core behavior and task management. |
| [`docs/team/`](docs/team/) | Shared AI session prompts, handoff template and task handoffs. |

Despite the directory name, **`dist/` is the maintained application source as well as the deployable static site**. Edit these files directly. Do not expect a build command to regenerate them.

## Run locally

Prerequisites: Git, Python 3 for the example server, and Node.js 22+ to run tests.

```bash
git clone https://github.com/jacqueathon/Stella-Zhang.git
cd Stella-Zhang
python3 -m http.server 8000 --directory dist
```

Open [http://localhost:8000](http://localhost:8000). On Windows, use `py -m http.server 8000 --directory dist` if `python3` is unavailable. Any equivalent static HTTP server can serve `dist/`.

For PDF import in the standalone demo, run `npm ci --ignore-scripts` and `npm run build:pdf` before starting the server. The account build already includes this step. PDF.js loads from the same origin when you choose a PDF. Excel and JSON imports work directly from the checkout.

Use an HTTP server rather than opening `index.html` as a file: the application loads JavaScript modules and fetches the company research JSON. No API keys or environment variables are needed.

### Validation

From the repository root:

```bash
node --check dist/app.mjs
node --check dist/workspace-backup.mjs
node --check dist/tasks.mjs
node --check dist/tasks-view.mjs
node --check dist/todo-list.mjs
node --test tests/*.test.mjs
```

The tests cover profile separation, recommendation behavior, eligibility boundaries, text/URL safeguards, storage warnings and task lifecycle, persistence, validation, filtering and rendering. Automated checks do not replace a browser review of the affected pages.

For UI changes, also check the relevant flows in a browser: profile switching, saving and reloading progress, search/filter controls, task editing and completion, and narrow-screen navigation.

## Deployment

The team demo is hosted at [hydrastack.vercel.app](https://hydrastack.vercel.app/). To deploy this repository as a static site on Vercel, use the project's existing configuration:

| Setting | Value |
| --- | --- |
| Framework preset | Other |
| Build command | Empty |
| Install command | Empty |
| Output directory | `dist` |
| Environment variables | None required |

A connected Vercel project controls which Git branch triggers deployment. Pushing a task branch does not merge it into `main`. Publish only `dist/` as website assets.

A ChatGPT Sites copy is a separate publication. GitHub changes do not automatically update it; it must be synced and published separately.

## Current scope

The published demo uses fictional data. The optional customer route syncs career profiles across devices. Personalized live searches and browser model tools run on request. Explore jobs reads collected records separately, including optional excerpts from the collector's local analysis process. The project has no PDF parsing, calendar integration or scheduled reminders.

Résumé import accepts plain-text `.txt` files for reference. Meeting plans and referral statuses are records entered by the user; they do not verify a booking or referral. Public contact records do not establish mentorship availability or hiring authority. Avoid entering sensitive personal records into demo profiles.

Fonts are loaded from Google Fonts, and mapped employer marks use Google's favicon service with an initials fallback. Source and LinkedIn links open external websites. See [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) for attribution and usage context.

## Contributing as a team

The canonical repository is [jacqueathon/Stella-Zhang](https://github.com/jacqueathon/Stella-Zhang). Read [AGENTS.md](AGENTS.md) and [CONTRIBUTING.md](CONTRIBUTING.md) before starting a session.

1. Inspect local changes and fetch the latest remote work; preserve unfinished edits before integrating updates.
2. Work on one task branch, such as `brian/task-name`, based on the latest `main`.
3. Make focused changes, run relevant checks and record a task handoff.
4. Use the next verified contributor checkpoint label, such as `Name Version N - Short description`.
5. Push the task branch and open a pull request for teammate review. An authorized team member merges after approval.

The repository holds shared context; teammates' assistants do not automatically share chat history, credentials or local changes.

- [Start an AI session](docs/team/AI-START-PROMPT.txt)
- [Finish an AI session](docs/team/AI-FINISH-PROMPT.txt)
- [Handoff template](docs/team/HANDOFF-TEMPLATE.md)
- [Task handoffs](docs/team/handoffs/)
- [Pull request template](.github/pull_request_template.md)

## Acknowledgements

Hydra Stack draws on Zal Career Command and ATLAS.ai source supplied by Shaun, and public BDashh job/recruiter research from Brian Uong. Private original archives, credentials, personal tailoring and backend records are excluded from this repository. Employer and research-source links remain attributed in the bundled data.

See [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) for the full source acknowledgements and licensing context.
