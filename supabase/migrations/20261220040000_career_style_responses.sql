begin;
-- Career style questionnaire answers, one row per customer. Optional for the dashboard:
-- until this table exists the answers stay in the customer's browser.
create table public.career_style_responses (
  owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  -- Contact details and targets the customer entered: name, email, phone, industries, roles.
  about jsonb check (about is null or (jsonb_typeof(about) = 'object' and pg_column_size(about) <= 4096)),
  -- Question id to chosen option, for example {"q1": "b"}.
  answers jsonb not null default '{}'::jsonb
    check (jsonb_typeof(answers) = 'object' and pg_column_size(answers) <= 2048),
  completed_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.career_style_responses enable row level security;
revoke all on public.career_style_responses from public, anon, authenticated;
grant select, delete on public.career_style_responses to authenticated;
grant insert (about, answers, completed_at), update (about, answers, completed_at)
  on public.career_style_responses to authenticated;

create policy career_style_read on public.career_style_responses for select to authenticated
  using (owner_id = (select auth.uid()));
create policy career_style_create on public.career_style_responses for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy career_style_edit on public.career_style_responses for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy career_style_remove on public.career_style_responses for delete to authenticated
  using (owner_id = (select auth.uid()));

create function public.career_style_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;
revoke all on function public.career_style_touch() from public, anon, authenticated;
create trigger career_style_touch before update on public.career_style_responses
  for each row execute function public.career_style_touch();
commit;
