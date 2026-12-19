alter table public.customer_workspaces
  add column university text check (char_length(university) <= 120);
grant select (university), insert (university), update (university)
  on public.customer_workspaces to authenticated;
