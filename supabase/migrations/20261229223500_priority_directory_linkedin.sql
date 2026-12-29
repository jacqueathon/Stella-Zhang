-- A missing link carries no implication about whether a profile exists.
-- Existing rows, grants, publication flags and read policies stay unchanged.
set local lock_timeout = '5s';
alter table public.priority_directory
  add column linkedin_url text
  constraint priority_directory_linkedin_url_check check (
    linkedin_url is null or
    linkedin_url collate "C" ~ '^https://www[.]linkedin[.]com/in/[A-Za-z0-9_-]{1,100}$'
  );
