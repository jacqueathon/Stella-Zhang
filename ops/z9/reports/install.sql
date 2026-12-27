-- Requires the existing paired status device. No cron, trigger or worker changes.
set local lock_timeout='2s';
create schema z2_bench;
revoke all on schema z2_bench from public,anon,authenticated,service_role;
create table z2_bench.reports (
  id bigint generated always as identity primary key,
  received_at timestamptz not null default clock_timestamp(),
  digest text not null unique,
  bytes integer not null check(bytes between 1 and 1048576),
  report jsonb not null
);
alter table z2_bench.reports enable row level security;
revoke all on z2_bench.reports from public,anon,authenticated,service_role;
revoke all on all sequences in schema z2_bench from public,anon,authenticated,service_role;

create function z2_bench.ingest(p_token text,p_report jsonb)
returns text language plpgsql security definer set search_path='' as $$
declare
  size_bytes int;
  h text;
  item jsonb;
begin
  if p_token is null or length(p_token)<>64 or p_token !~ '^[0-9a-f]+$' or not exists (
    select from z2_monitor.device where enabled and fingerprint=encode(sha256(convert_to(p_token,'UTF8')),'hex')
  ) then return 'denied'; end if;
  if p_report is null or jsonb_typeof(p_report)<>'object' then return 'invalid'; end if;
  size_bytes:=octet_length(p_report::text);
  if size_bytes>1048576 or not p_report ?& array['batch','saved_at','cases','benchmark']
    or (p_report - array['batch','saved_at','cases','benchmark']) <> '{}'::jsonb
    or coalesce(p_report->>'batch','') !~ '^batch-[0-9a-f]{16}$'
    or coalesce(p_report->>'saved_at','') !~ '^[0-9]{10}$'
    or jsonb_typeof(p_report->'benchmark')<>'object'
    or jsonb_typeof(p_report->'cases')<>'array' then return 'invalid'; end if;
  if jsonb_array_length(p_report->'cases') not between 1 and 150 then return 'invalid'; end if;
  if ((p_report->'benchmark') - array['version','kind','summary','baseline','metrics','limitations','recommendation','duration_seconds','audit','first_pass','eligible','held','reviewable','excluded','cycle','models'])<>'{}'::jsonb then return 'invalid'; end if;
  if p_report::text ~* '(sb_secret_|sb_publishable_|discord(app)?[.]com/api/webhooks|[a-z0-9_.+-]+@[a-z0-9.-]+[.][a-z]{2,}|[a-z]:\\\\|"(token|access_token|device|credential|resume|profile|email|password|api_key|secret|cv|logs|prompt|session|authorization|service_role|webhook)"[ ]*:)' then return 'invalid'; end if;
  for item in select value from jsonb_array_elements(p_report->'cases') loop
    if jsonb_typeof(item)<>'object' or (item-array['employer','state','evidence','focus','draft','review','original','revision','seconds','issue','revision_issue','format_retry','audit','models'])<>'{}'::jsonb
      or coalesce(item->>'state','') not in ('human review','held','insufficient evidence')
      or jsonb_typeof(item->'employer') is distinct from 'string'
      or length(coalesce(item->>'employer','')) not between 1 and 180
      or (item->>'state'='human review' and (jsonb_typeof(item->'draft') is distinct from 'object' or item->'draft'='{}'::jsonb)) then return 'invalid'; end if;
  end loop;
  h:=encode(sha256(convert_to(p_report::text,'UTF8')),'hex');
  if not pg_try_advisory_xact_lock(293024,117) then return 'retry'; end if;
  if exists(select from z2_bench.reports where digest=h) then return 'duplicate'; end if;
  if (select count(*)>=500 or coalesce(sum(bytes),0)+size_bytes>25165824 from z2_bench.reports) then return 'quota'; end if;
  insert into z2_bench.reports(digest,bytes,report) values(h,size_bytes,p_report);
  return 'stored';
end $$;
revoke all on function z2_bench.ingest(text,jsonb) from public,anon,authenticated,service_role;
grant usage on schema z2_bench to anon;
grant execute on function z2_bench.ingest(text,jsonb) to anon;
create function public.z2_bench_upload(p_token text,p_report jsonb)
returns text language sql security invoker set search_path='' as $$
  select z2_bench.ingest(p_token,p_report)
$$;
revoke all on function public.z2_bench_upload(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.z2_bench_upload(text,jsonb) to anon;

create view z2_bench.summary with (security_invoker=true) as
select r.id,r.received_at, to_timestamp((r.report->>'saved_at')::bigint) as saved_at,
 r.report->>'batch' as batch,r.report->'benchmark'->>'version' as version,
 r.report->'benchmark'->>'kind' as kind,
 count(*) total,count(*) filter(where c->>'state'='human review') reviewable,
 count(*) filter(where c->>'state'='held') held,
 count(*) filter(where c->>'state'='insufficient evidence') insufficient,
 count(*) filter(where c->'review'->'grounded'='false'::jsonb) grounding_failed
from z2_bench.reports r cross join lateral jsonb_array_elements(r.report->'cases') c
group by r.id;
revoke all on z2_bench.summary from public,anon,authenticated,service_role;
