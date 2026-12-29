begin;
-- Career details for each customer, for the team's reference: what the uploaded resume shows
-- and what the career style questionnaire suggests. One row per account, removed with it.
-- The resume file and its text are not stored here.
create table public.customer_insights (
  owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  -- From the resume.
  years_experience numeric(4,1) check (years_experience between 0 and 80),
  top_industry text not null default '' check (char_length(top_industry) <= 60),
  -- [{"industry", "months", "jobs", "relevance": "direct|transferable|limited", "why"}]
  industry_history jsonb not null default '[]'::jsonb
    check (jsonb_typeof(industry_history) = 'array' and octet_length(industry_history::text) <= 8192),
  -- Where they are now. customer_workspaces.preferred_location is where they want to work.
  current_location text not null default '' check (char_length(current_location) <= 120),
  recent_titles jsonb not null default '[]'::jsonb
    check (jsonb_typeof(recent_titles) = 'array' and octet_length(recent_titles::text) <= 2048),
  phone text not null default '' check (phone ~ '^(\+?[0-9]{7,15})?$'),
  linkedin_url text not null default ''
    check (linkedin_url = '' or (linkedin_url ~ '^https://www\.linkedin\.com/in/[A-Za-z0-9%_-]+$' and char_length(linkedin_url) <= 200)),
  resume_scanned_at timestamptz,
  -- From the questionnaire.
  personality_type text not null default '' check (char_length(personality_type) <= 40),
  personality_scores jsonb check (personality_scores is null or (jsonb_typeof(personality_scores) = 'object' and octet_length(personality_scores::text) <= 1024)),
  job_types jsonb not null default '[]'::jsonb
    check (jsonb_typeof(job_types) = 'array' and octet_length(job_types::text) <= 2048),
  personality_at timestamptz,
  updated_at timestamptz not null default now()
);
comment on table public.customer_insights is
  'Best guesses from fixed rules in the browser. For reference and recommendations. Never use to screen or reject anyone.';
alter table public.customer_insights enable row level security;
revoke all on public.customer_insights from public, anon, authenticated;
grant select, delete on public.customer_insights to authenticated;
grant insert (years_experience, top_industry, industry_history, current_location, recent_titles, phone, linkedin_url, resume_scanned_at,
              personality_type, personality_scores, job_types, personality_at),
      update (years_experience, top_industry, industry_history, current_location, recent_titles, phone, linkedin_url, resume_scanned_at,
              personality_type, personality_scores, job_types, personality_at)
  on public.customer_insights to authenticated;

create policy customer_insights_read on public.customer_insights for select to authenticated
  using (owner_id = (select auth.uid()));
create policy customer_insights_create on public.customer_insights for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy customer_insights_edit on public.customer_insights for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy customer_insights_remove on public.customer_insights for delete to authenticated
  using (owner_id = (select auth.uid()));

create function public.customer_insights_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;
revoke all on function public.customer_insights_touch() from public, anon, authenticated;
create trigger customer_insights_touch before update on public.customer_insights
  for each row execute function public.customer_insights_touch();
commit;
