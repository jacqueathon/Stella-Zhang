begin;
-- Keep all historical values, including blanks on pre-matching accounts.
alter table public.customer_workspaces
  drop constraint customer_workspaces_career_focus_check,
  drop constraint customer_workspaces_preferred_location_check,
  add constraint customer_workspaces_career_focus_check check (char_length(career_focus) <= 100),
  add constraint customer_workspaces_preferred_location_check check (char_length(preferred_location) <= 180),
  add column target_roles text not null default '' check (char_length(target_roles) <= 200),
  add column industries text not null default '' check (char_length(industries) <= 160),
  add column degree text not null default '' check (char_length(degree) <= 120),
  add column experience text not null default '' check (char_length(experience) <= 800),
  add column opportunity_type text not null default ''
    check (opportunity_type in ('', 'Internship', 'Co-op', 'New graduate', 'Entry level', 'Part-time', 'Full-time', 'Experienced')),
  add column work_mode text not null default '' check (work_mode in ('', 'On-site', 'Hybrid', 'Remote')),
  add column start_month text not null default ''
    check (start_month = '' or start_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$');
grant insert (target_roles, industries, degree, experience, opportunity_type, work_mode, start_month),
      update (target_roles, industries, degree, experience, opportunity_type, work_mode, start_month)
  on public.customer_workspaces to authenticated;
commit;
