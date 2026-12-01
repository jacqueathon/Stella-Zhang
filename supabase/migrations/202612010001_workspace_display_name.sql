begin;
alter table public.customer_workspaces add column display_name text
  check (char_length(trim(display_name)) between 1 and 70);
grant insert (display_name), update (display_name) on public.customer_workspaces to authenticated;
commit;
