-- Requires the Phase 2 atlas_intel schema. Metadata only, no forecast approvals.
set local lock_timeout='2s';
alter table atlas_intel.document_versions add column metadata jsonb not null default '{}';
create table atlas_intel.candidates(
  version_id uuid references atlas_intel.document_versions not null,
  company_id uuid references public.companies not null,
  kind text not null check(kind in ('news','press_release','layoff_notice','filing')),
  discovered_at timestamptz not null default now(),
  primary key(version_id,company_id)
);
create index candidates_company on atlas_intel.candidates(company_id,discovered_at desc);
create table atlas_intel.coverage(
  run_id uuid not null, company_id uuid references public.companies not null,
  channel text not null check(channel in ('news','press_release','layoff_notice','filing')),
  outcome text not null check(outcome in ('ok','partial','error','unmapped','no_contact')),
  matched integer not null check(matched between 0 and 50),
  checked_at timestamptz not null default now(),
  primary key(run_id,company_id,channel)
);
create index coverage_history on atlas_intel.coverage(company_id,checked_at desc);
alter table atlas_intel.coverage enable row level security;
alter table atlas_intel.candidates enable row level security;
revoke all on atlas_intel.coverage,atlas_intel.candidates from public,anon,authenticated,service_role;

create function public.atlas_collect_v1(batch jsonb) returns int
language plpgsql security definer set search_path='' as $$
declare
  b jsonb; r jsonb; cid uuid; sid uuid; did uuid; vid uuid;
  inserted int:=0; n int; feed_kind text;
begin
  if jsonb_typeof(batch) is distinct from 'array' or jsonb_array_length(batch)>30
     or octet_length(batch::text)>800000 then raise exception 'invalid batch';end if;
  for b in select value from jsonb_array_elements(batch) loop
    select id into strict cid from public.companies where name=b->>'company';
    if jsonb_typeof(b->'items') is distinct from 'array' then raise exception 'missing array';end if;
    insert into atlas_intel.coverage(run_id,company_id,channel,outcome,matched)
    values((b->>'run')::uuid,cid,b->>'channel',b->>'outcome',jsonb_array_length(b->'items'))
    on conflict do nothing;
    if not found then continue;end if;
    for r in select value from jsonb_array_elements(b->'items') loop
      if r->>'company' is distinct from b->>'company' or r->>'kind' is distinct from b->>'channel'
        or coalesce(r->>'feed','') !~ '^https://(news[.]google[.]com/rss/search[?]|www[.]prnewswire[.]com/rss/|data[.]sec[.]gov/submissions/|edd[.]ca[.]gov/siteassets/)'
        or coalesce(r->>'url','') !~ '^https://(news[.]google[.]com/|www[.]prnewswire[.]com/|www[.]sec[.]gov/Archives/|edd[.]ca[.]gov/siteassets/)'
        or jsonb_typeof(r->'meta') is distinct from 'object' or length(r->>'title')>1500
      then raise exception 'invalid candidate';end if;
      feed_kind:=case when r->>'feed' like 'https://news.google.com/%' then 'news' else r->>'kind' end;
      insert into atlas_intel.sources(name,kind,feed_url,enabled,permission_note)
      values(split_part(r->>'feed','/',3),feed_kind,r->>'feed',true,'Public feed metadata only, Atlas v1')
      on conflict(feed_url) do nothing;
      select id into strict sid from atlas_intel.sources where feed_url=r->>'feed' and enabled;
      insert into atlas_intel.documents(source_id,canonical_url) values(sid,r->>'url')
      on conflict(canonical_url) do nothing;
      select id into strict did from atlas_intel.documents where canonical_url=r->>'url';
      insert into atlas_intel.document_versions(document_id,title,published_at,collector_version,metadata,content_sha256)
      values(did,r->>'title',(r->>'published')::timestamptz,'atlas-1',r->'meta',
        encode(sha256(convert_to((r-'feed'-'company')::text,'UTF8')),'hex'))
      on conflict(document_id,content_sha256) do nothing returning id into vid;
      if not found then
        select id into strict vid from atlas_intel.document_versions where document_id=did
          and content_sha256=encode(sha256(convert_to((r-'feed'-'company')::text,'UTF8')),'hex');
      end if;
      insert into atlas_intel.candidates(version_id,company_id,kind) values(vid,cid,r->>'kind') on conflict do nothing;
      get diagnostics n = row_count;
      inserted:=inserted+n;
    end loop;
  end loop;
  return inserted;
end $$;
revoke all on function public.atlas_collect_v1(jsonb) from public,anon,authenticated;
grant execute on function public.atlas_collect_v1(jsonb) to service_role;
