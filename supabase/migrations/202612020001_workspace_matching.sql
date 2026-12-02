begin;
alter table public.customer_workspaces
  add column career_focus text not null default ''
    check (career_focus in ('', 'Marketing & growth', 'Data & analytics', 'Finance & business')),
  add column preferred_location text not null default ''
    check (preferred_location in ('', 'Orange County', 'Inland Empire', 'Los Angeles County')),
  add column graduation_month text not null default ''
    check (graduation_month = '' or graduation_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  add column skills text not null default '' check (char_length(skills) <= 400);
grant insert (career_focus, preferred_location, graduation_month, skills),
      update (career_focus, preferred_location, graduation_month, skills)
  on public.customer_workspaces to authenticated;
commit;
