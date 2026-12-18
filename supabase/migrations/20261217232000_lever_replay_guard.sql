-- Transitional protection for verified repairs while older laptop collectors are active.
-- Only an exact replay of the recorded partial text against its paired full version is ignored.
create table career_feed.lever_repairs (
  job_id uuid primary key, partial_hash bytea not null, full_hash bytea not null,
  repaired_at timestamptz not null default now()
);
alter table career_feed.lever_repairs enable row level security;
revoke all on career_feed.lever_repairs from public,anon,authenticated;
create function career_feed.keep_lever_sections() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if exists (
    select 1 from career_feed.lever_repairs r where r.job_id=old.id
    and r.partial_hash=sha256(convert_to(new.description,'UTF8'))
    and r.full_hash=sha256(convert_to(old.description,'UTF8'))
  ) then
    new.description:=old.description;
    new.description_hash:=old.description_hash;
    new.last_changed_at:=old.last_changed_at;
  end if;
  return new;
end $$;
revoke all on function career_feed.keep_lever_sections() from public,anon,authenticated;
create trigger keep_lever_sections before update of description on public.jobs
for each row when (old.source_url like 'https://jobs.lever.co/%'
  and new.source_url=old.source_url and new.title=old.title
  and new.location is not distinct from old.location
  and new.description is distinct from old.description)
execute function career_feed.keep_lever_sections();
