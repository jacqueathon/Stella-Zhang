# Resume details

New accounts must upload a resume (PDF or Word, up to 5 MB) on the profile form. The browser reads the file with fixed rules, works out a few career details and saves them to the account for the team's reference. They are not shown to the student on the page. The form says what is saved and who can see it.

## What is saved

One row per account in `public.customer_insights`:

| Column | Meaning |
| --- | --- |
| `years_experience` | Years covered by jobs. Overlapping jobs count once. School, projects and volunteering do not count. |
| `top_industry` | Industry with the most months |
| `industry_history` | Every industry found, with months, number of jobs, and whether it is `direct`, `transferable` or `limited` for the student's stated direction, with a reason |
| `current_location` | City and state from the contact details, or from the latest job or school. Separate from `preferred_location`, which is where they want to work. |
| `recent_titles`, `phone`, `linkedin_url` | As written on the resume |
| `personality_type`, `personality_scores`, `job_types` | Added when the questionnaire is finished |

The resume file and its text are not saved here. Nothing is sent to an AI service, an employer or the networking worker. Skills are not extracted.

## Reading it

In the Supabase SQL editor:

```sql
select u.email, w.display_name, i.*
from public.customer_insights i
join auth.users u on u.id = i.owner_id
left join public.customer_workspaces w on w.owner_id = i.owner_id
order by i.updated_at desc;
```

These are best guesses. Unusual layouts can be misread, so do not use them to screen or reject anyone. Nothing in the app ranks by the resume columns yet.

## Rollout

1. Apply `supabase/migrations/20261229230000_customer_insights.sql` before or together with the site change. Until it exists, sign-up still requires a resume but the details are not kept.
2. Run `tests/customer-insights.sql` in an isolated database with two `auth.users` rows.
3. Build with `npm run build:account` (or `npm run build:pdf` for a local copy). It adds the PDF reader. Without it Word files work and PDFs show a message.

## Limits

- A scanned resume (a picture of text) cannot be read. The student is asked for a Word file or a text-based PDF, and cannot finish sign-up without one.
- Accounts created before this change are not asked for a resume. They can add one from My workspace.
