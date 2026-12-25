-- Keep historical versions but exclude expressions of interest from the current feed.
insert into hs_remote.conflicts(version_id)
select id from hs_remote.versions
where trim(payload->>'title') ~* '^(apply here|general application|join our talent community)$| - future opportunities$'
on conflict do nothing;
