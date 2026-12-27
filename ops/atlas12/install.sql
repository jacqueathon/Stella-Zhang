-- Standalone installation. No changes to existing schedules, roles, workers or data.
set local lock_timeout='800ms';
create schema atlas12;
revoke all on schema atlas12 from public,anon,authenticated,service_role;
create table atlas12.routes(employer text,kind text,host text,primary key(employer,kind,host));
insert into atlas12.routes values
('TCL North America','wire','www.prnewswire.com'),
('TCL North America','partner','www.prnewswire.com'),
('Divergent Technologies','wire','www.prnewswire.com'),
('Divergent Technologies','partner','investors.l3harris.com'),
('Experian','wire','www.prnewswire.com'),
('Rocket Lab','ir','investors.rocketlabcorp.com'),
('ZipRecruiter','wire','www.prnewswire.com'),
('AEG Worldwide','partner','www.prnewswire.com'),
('AEG Worldwide','wire','www.prnewswire.com'),
('GoodLeap','wire','www.prnewswire.com'),
('LA28','wire','www.prnewswire.com'),
('LA28','partner','www.prnewswire.com'),
('MediaAlpha','ir','investors.mediaalpha.com'),
('MG Properties','wire','www.prnewswire.com'),
('NC America','partner','www.gamespress.com'),
('Service Champions','parent','www.prnewswire.com'),
('Service Champions','event','business.breachamber.com'),
('SingerLewak','press','insidepublicaccounting.com'),
('Twitch','event','www.twitchcon.com'),
('Twitch','wire','www.prnewswire.com'),
('Ware Malcomb','press','www.connectcre.com'),
('Ware Malcomb','wire','www.prnewswire.com'),
('Compa','partner','www.mercer.com'),
('Compa','wire','www.prnewswire.com'),
('Match Group','rss','ir.mtch.com'),
('Veeva Systems','rss','ir.veeva.com'),
('*','industry','www.prnewswire.com'),
('*','industry','insidepublicaccounting.com'),
('*','industry','rebusinessonline.com'),
('*','industry','www.connectcre.com'),
('*','industry','www.globenewswire.com'),
('*','industry','news.uci.edu');
create table atlas12.runs(
 run text primary key, recorded timestamptz default now() not null,
 checks jsonb not null,result jsonb not null
);
create table atlas12.evidence(
 company_id uuid not null, title text not null,url text not null,kind text not null,
 published date,seen timestamptz not null default now(),first_run text not null,
 fingerprint text primary key
);
alter table atlas12.routes enable row level security;
alter table atlas12.evidence enable row level security;
alter table atlas12.runs enable row level security;

create function public.atlas12_review(req jsonb) returns jsonb language plpgsql security definer
set search_path=pg_catalog as $$
declare
 rid text:=req->>'run'; outp jsonb; n int; co int;
begin
 if not pg_try_advisory_xact_lock(118113,1202) then raise exception 'Busy'; end if;
 if rid is null or rid !~ '^[0-9]{1,20}-[0-9]{1,6}$' or octet_length(req::text)>1000000
 or jsonb_typeof(req->'rows') is distinct from 'array' or jsonb_array_length(req->'rows')>1200
 or jsonb_typeof(req->'checks') is distinct from 'array' or jsonb_array_length(req->'checks') not between 18 and 80
 or jsonb_array_length(req->'panel') is distinct from 95 or jsonb_array_length(req->'fallback') is distinct from 18
 or (select count(distinct employer) from atlas11.panel join jsonb_array_elements_text(req->'panel') x on employer=x.value)<>95
 or (select count(distinct employer) from atlas12.routes join jsonb_array_elements_text(req->'fallback') x on employer=x.value where employer<>'*')<>18
 then raise exception 'Bad envelope'; end if;
 select result into outp from atlas12.runs where run=rid;
 if found then return outp; end if;
 if exists(select from atlas12.routes r where not exists(
 select from jsonb_array_elements(req->'checks') c where (c->>'employer',c->>'host',c->>'kind')=(r.employer,r.host,r.kind)
 and c->>'state' in ('paused','restricted','excluded','offsite','unavailable','robots','error','matched','no_match')))
 then raise exception 'Missing route'; end if;
 if pg_database_size(current_database())>=440000000
 or (select count(*) from atlas12.runs where recorded>now()-interval '24 hours')>=4 then raise exception 'Review budget reached'; end if;
 with valid as (
  select p.company_id,x.title,x.url,x.kind,x.day
  from jsonb_to_recordset(req->'rows') x(employer text,title text,url text,kind text,day date)
  join atlas11.panel p using(employer)
  join atlas12.routes r on r.employer=case when x.kind='industry' then '*' else x.employer end
   and r.kind=x.kind and r.host=split_part(x.url,'/',3)
  where length(x.url)<=500 and x.url ~ '^https://[a-zA-Z0-9.-]+/[^[:space:]<>"\\?#]+$'
   and length(x.title) between 8 and 300 and x.title !~* '@|https?://|[<>[:cntrl:]]|ignore previous'
   and (x.day is null or x.day between date '2022-01-01' and (now() at time zone 'America/Los_Angeles')::date)
   and (x.kind<>'industry' or position(lower(p.employer) in lower(x.title))>0)
 ), written as (
  insert into atlas12.evidence(company_id,title,url,kind,published,first_run,fingerprint)
  select v.*,rid,encode(sha256(convert_to(jsonb_build_array(company_id,title,url,kind,day)::text,'UTF8')),'hex')
  from valid v on conflict do nothing returning company_id
 ) select count(*),count(distinct company_id) into n,co from written;
 outp:=jsonb_build_object('new_records',n,'employers_with_additions',co,'checked',95);
 insert into atlas12.runs(run,checks,result) values(rid,req->'checks',outp);
 if pg_total_relation_size('atlas12.evidence')+pg_total_relation_size('atlas12.runs')>4194304 then
  raise exception 'Storage cap. Run rolled back'; end if;
 return outp;
end $$;
revoke all on function public.atlas12_review(jsonb) from public,anon,authenticated;
grant execute on function public.atlas12_review(jsonb) to service_role;

-- Score source provenance only. Discovery dates never become publication dates.
create view atlas12.review with (security_invoker=true) as
with raw as (
 select company_id,title,url,kind,published,seen from atlas12.evidence
 union all select company_id,title,url,case when channel='filing' and url like 'https://www.sec.gov/Archives/%'
 then 'filing' else 'existing' end,source_day,recorded from atlas18.review
 where source_day between date '2022-01-01' and current_date
 union all select company_id,label,url,'undated',null::date,seen from atlas11.leads where channel<>'social'
), rated as (
 select *,case kind when 'filing' then 98 when 'ir' then 95 when 'rss' then 95 when 'wire' then 85
 when 'partner' then 75 when 'press' then 70 when 'industry' then 60 when 'existing' then 50
 when 'parent' then 40 when 'event' then 40 else 25 end source_score,
 regexp_replace(lower(title),'[^[:alnum:]]','','g') norm from raw
), groups as (
 select *,case when published is not null and length(norm)>=25 then norm else url end group_key
 from rated
)
select distinct on(company_id,published,group_key) company_id,title,url,kind,published,seen,source_score,
 count(*) over(partition by company_id,published,group_key) copies,
 case when published is null then 'date_missing' when kind in ('parent','event') then 'scope_review'
 when published<(now() at time zone 'America/Los_Angeles')::date-180 then 'historical' else 'recent_candidate' end category
from groups order by company_id,published,group_key,source_score desc,seen,url;

create view atlas12.coverage with (security_invoker=true) as
with candidates as (
 select company_id,count(*) total,count(*) filter(where category='recent_candidate') recent,
 count(*) filter(where category='historical') historical,max(published) newest from atlas12.review group by company_id
), verified as (
 select company_id,count(*) current_context from atlas18.recent group by company_id
), attempts as (
 select c->>'employer' employer,string_agg(distinct c->>'state',', ' order by c->>'state') outcomes
 from (select checks from atlas12.runs order by recorded desc limit 1) last_run
 cross join lateral jsonb_array_elements(checks) c group by 1
)
select p.company_id,p.employer,a.outcomes,coalesce(c.total,0) candidates,coalesce(c.recent,0) recent,
 coalesce(c.historical,0) historical,c.newest,coalesce(v.current_context,0) current_context,
 case when v.current_context>0 then 'existing_context' when c.recent>0 then 'review_needed'
 else 'missing_recent' end stage from atlas11.panel p left join candidates c using(company_id)
 left join verified v using(company_id) left join attempts a using(employer);
revoke all on all tables in schema atlas12 from public,anon,authenticated,service_role;
