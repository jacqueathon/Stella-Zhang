-- Finite, low-frequency archive discovery. No public RPC, no model ingestion.
create table hs_vault.requests(
 id bigint generated always as identity primary key, provider text, subject text,
 target date, endpoint text unique not null, status text default 'queued', req bigint unique,
 started timestamptz, finished timestamptz, matches int,
 check(endpoint ~ '^https://(archive\.org/wayback/available\?|index\.commoncrawl\.org/CC-MAIN-|api\.github\.com/repos/SimplifyJobs/|raw\.githubusercontent\.com/SimplifyJobs/)')
);
create table hs_vault.leads(
 request_id bigint references hs_vault.requests, employer text, observed date, url text, title text, location text, evidence text,
 primary key(request_id,employer,url)
);
create table hs_vault.boards(employer text primary key references atlas_top.targets(name),path text not null);
insert into hs_vault.boards
select t.name,regexp_replace(coalesce(c.career_page_url,s.board_url),'^https://','') from atlas_top.targets t
left join public.companies c on c.name=t.name left join public.collector_sources s on s.employer_name=t.name
where coalesce(c.career_page_url,s.board_url) ~ '^https://[a-zA-Z0-9./_-]+$' on conflict do nothing;
insert into hs_vault.boards values
 ('AbbVie / Allergan Aesthetics','careers.abbvie.com'),
 ('Capital Group','www.capitalgroup.com/about-us/careers.html'),
 ('Disney / Disneyland Resort','www.disneycareers.com/en/search-jobs'),
 ('Hyundai Motor America','careers-americas.hyundai.com/hma/search'),
 ('ITT Cannon','www.ittcannon.com'),
 ('PIMCO','www.pimco.com/us/en/about-us/careers'),
 ('Pacific Life','careers.pacificlife.com/us/en/home'),
 ('Rivian','careers.rivian.com/careers-home/jobs'),
 ('Taco Bell','jobs.tacobell.com/corporate') on conflict do nothing;
insert into hs_vault.requests(provider,subject,target,endpoint)
select provider,employer,make_date(yr,6,30),case provider
 when 'wayback' then 'https://archive.org/wayback/available?url='||replace(prefix,'/','%2F')||'&timestamp='||yr||'0630'
 else 'https://index.commoncrawl.org/CC-MAIN-'||idx||'-index?url='||replace(prefix,'/','%2F')||'%2F%2A&output=json&limit=25' end
from hs_vault.boards b cross join (values(2022,'2022-49'),(2023,'2023-50'),(2024,'2024-51'),(2025,'2025-51'),(2026,'2026-51')) y(yr,idx)
cross join (values('wayback'),('commoncrawl')) p(provider)
cross join lateral (select case when yr<=2023 then replace(b.path,'job-boards.greenhouse.io','boards.greenhouse.io') else b.path end prefix) paths
order by yr,employer,provider;
-- Two pre-2024 years supplement the established 2024-26 feed.
insert into hs_vault.requests(provider,subject,target,endpoint)
select 'commit',repo,d::date,'https://api.github.com/repos/SimplifyJobs/'||repo||'/commits?until='||d::date||'T23:59:59Z&per_page=1'
from (values('New-Grad-Positions'),('Summer2026-Internships')) a(repo)
cross join (select (m+interval '1 month -1 day')::date d from generate_series(timestamp '2022-01-01',timestamp '2023-12-01',interval '1 month')m) x
order by d desc;
create function hs_vault.read_archive(r hs_vault.requests,body text) returns int language plpgsql set search_path=pg_catalog as $$
declare j jsonb; rev text; seen date; n int; modern boolean;
begin
 if r.provider='commit' then
  j:=body::jsonb->0;
  if j is null then return 0; end if;
  rev:=j->>'sha'; seen:=(j#>>'{commit,committer,date}')::timestamptz at time zone 'UTC';
  if rev~'^[0-9a-f]{40}$' and seen between '2022-01-01' and r.target then
   insert into hs_vault.requests(provider,subject,target,endpoint) values('github',r.subject,seen,
    'https://raw.githubusercontent.com/SimplifyJobs/'||r.subject||'/'||rev||'/README.md') on conflict do nothing;
   return 1;
  end if;
  return 0;
 elsif r.provider='github' then
  modern:=body~*'Company\s*\|\s*(Role|Position)\s*\|\s*Location';
  if not modern and body!~*'(Location|Name)\s*\|' then raise exception 'Unknown table'; end if;
  with lines as (select string_to_array(btrim(trim(l),'|'),'|') c,l,num from string_to_table(body,E'\n') with ordinality as lineset(l,num)
    where l like '%|%|%' and length(l)<8000),
  parts as (select regexp_replace(lower(coalesce(substring(c[1] from '\[([^]]+)\]'),c[1])),'[^a-z0-9]','','g') alias,
    trim(case when modern then c[2] else c[3] end) role,
    trim(case when modern then c[3] else c[2] end) loc,l,num from lines where cardinality(c)>=3)
  insert into hs_vault.leads
  select r.id,t.name,r.target,'https://github.com/SimplifyJobs/'||r.subject||'/blob/'||split_part(r.endpoint,'/',6)||'/README.md#L'||num,
    left(role,350),left(loc,250),left(l,1600)
  from parts join atlas_top.targets t on alias=any(t.aliases) where length(role)>1 and length(loc)>0 on conflict do nothing;
 elsif r.provider='wayback' then
  j:=body::jsonb#>'{archived_snapshots,closest}';
  if j->>'status'='200' and j->>'timestamp' ~ '^202[2-6][0-9]{10}$' and j->>'url' ~ '^https?://web\.archive\.org/web/' then
   insert into hs_vault.leads values(r.id,r.subject,to_date(left(j->>'timestamp',8),'YYYYMMDD'),
     regexp_replace(j->>'url','^http:','https:'),null,null,'Nearest captured page. Check date and contents.') on conflict do nothing;
  else return 0; end if;
 elsif r.provider='commoncrawl' then
  with rows as (select l::jsonb x from string_to_table(body,E'\n') l where left(l,1)='{' limit 25)
  insert into hs_vault.leads
  select r.id,r.subject,to_date(left(x->>'timestamp',8),'YYYYMMDD'),x->>'url',null,null,
   jsonb_build_object('warc',x->>'filename','offset',x->>'offset','length',x->>'length')::text
  from rows where x->>'status'='200' and x->>'timestamp'~'^202[2-6][0-9]{10}$'
   and x->>'url'~'^https?://' and length(x->>'url')<1500 on conflict do nothing;
 else raise exception 'Unknown source'; end if;
 get diagnostics n=row_count;return n;
end $$;
create function hs_vault.tick() returns void language plpgsql set search_path=pg_catalog set lock_timeout='1s' set jit=off as $$
declare r hs_vault.requests; response record; n int;
begin
 if not pg_try_advisory_xact_lock(hashtext('hs_vault.tick')) then return; end if;
 for r in select * from hs_vault.requests where status='waiting' order by started limit 4 for update skip locked loop
 begin
  select status_code,content into response from net._http_response where id=r.req;
  if response.status_code is null and r.started>now()-interval '15 minutes' then continue;end if;
  if response.status_code=200 and octet_length(response.content) between 2 and 4000000 then
   n:=hs_vault.read_archive(r,response.content);
   update hs_vault.requests set status=case when n>0 then 'captured' else 'empty' end,matches=n,finished=now() where id=r.id;
  else
   update hs_vault.requests set status=case when response.status_code=404 and r.provider='commoncrawl' and response.content like '%No Captures found%' then 'empty'
     when response.status_code=200 then 'size-limit' else 'http-'||coalesce(response.status_code::text,'timeout') end,finished=now() where id=r.id;
  end if;
 exception when others then
  update hs_vault.requests set status='parse-'||sqlstate,finished=now() where id=r.id;
 end;
 end loop;
 if pg_database_size(current_database())>335000000 or exists(select from hs_vault.requests where status='waiting' or started>now()-interval '9 minutes') then return;end if;
 select * into r from hs_vault.requests q where status='queued'
 and not exists(select from hs_vault.requests p where p.provider=q.provider and p.finished>now()-interval '1 day' and p.status in ('http-403','http-429'))
 and (select count(*) from hs_vault.requests p where p.provider=q.provider and p.finished>now()-interval '6 hours' and (p.status like 'http-%' or p.status like 'parse-%'))<3
 order by case when provider='github' then 0 else 1 end,
 (select max(started) from hs_vault.requests h where h.provider=q.provider) nulls first,id limit 1 for update skip locked;
 if found then
  update hs_vault.requests set started=now(),status='waiting',req=net.http_get(url:=r.endpoint,
   headers:='{"User-Agent":"HydraStack-Archive/1.0"}'::jsonb,timeout_milliseconds:=18000) where id=r.id;
 end if;
end $$;
revoke all on all functions in schema hs_vault from public,anon,authenticated,service_role;
revoke all on all tables in schema hs_vault from public,anon,authenticated,service_role;
do $$declare t record; begin
 for t in select tablename from pg_tables where schemaname='hs_vault' loop
 execute format('alter table hs_vault.%I enable row level security',t.tablename);
 end loop;
end $$;
select cron.schedule('vault-recover-v1','5,15,25,35,45,55 * * * *',$job$set statement_timeout='15s';select hs_vault.tick()$job$);
