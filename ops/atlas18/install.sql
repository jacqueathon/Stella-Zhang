-- Owner-only, independent, append-only. Never applied by a repository workflow.
set local lock_timeout='750ms';
create schema atlas18;
revoke all on schema atlas18 from public,anon,authenticated,service_role;
create table atlas18.facts(
 company_id uuid not null, source_day date not null, origin text not null,
 topic text not null, scope text not null, fact text not null, url text not null check(url like 'https://%'),
 recorded timestamptz default now() not null,
 primary key(company_id,url,source_day,origin,topic,recorded)
);
create table atlas18.review(
 company_id uuid not null, source_day date not null, channel text not null,
 title text not null, url text not null, recorded timestamptz default now() not null,
 primary key(company_id,url,source_day,channel,recorded)
);
create table atlas18.extracts(
 company_id uuid not null, job_id uuid not null, fingerprint text not null,
 revision text not null, role_group text not null, fields jsonb not null,
 recorded timestamptz default now() not null, primary key(company_id,job_id,fingerprint)
);
create table atlas18.counts(
 company_id uuid not null, role_group text not null, day date not null, ads integer not null check(ads>=0),
 recorded timestamptz default now() not null, primary key(company_id,role_group,day,recorded)
);
create table atlas18.cycles(
 started timestamptz primary key default clock_timestamp(), checkpoint timestamptz,
 added_jobs int, added_facts int, added_leads int, added_days int
);
do $$
declare t text;
begin
 foreach t in array array['facts','review','extracts','counts','cycles'] loop
  execute format('alter table atlas18.%I enable row level security',t);
 end loop;
end $$;

-- Independent official-source checks. No inferred causal connection to a vacancy.
insert into atlas18.facts(company_id,source_day,origin,topic,scope,fact,url)
select r.company_id,x.d::date,'official',x.topic,x.scope,x.fact,x.url
from z2_v95.roster r join (values
('Anduril Industries','2026-10-27','product','US computing','Anduril and Qualcomm announced BlueChip, a US computer manufacturing initiative.','https://www.anduril.com/news/anduril-and-qualcomm-unveil-bluechip-to-rebuild-american-computer-manufacturing'),
('FieldAI','2026-10-01','partnership','Singapore robotics','FieldAI was named a partner at the opening of the HTX humanoid robotics centre in Singapore.','https://www.fieldai.com/news/htx-opens-singapores-home-team-humanoid-robotics-centre-with-fieldai-as-a-partner'),
('LA28','2026-10-28','marketing','Los Angeles Games','LA28 introduced the Stars Align slogan and released a campaign film for the Olympic and Paralympic Games.','https://la28.org/en/newsroom/la28-unveils-the-official-slogan-of-the-2028-olympic-and-paralympic-games-stars-align.html'),
('Trace3','2026-11-19','product','IT recovery','Trace3 introduced Managed Resilience, combining its managed operations with Rubrik recovery technology.','https://www.trace3.com/announcements')
) x(employer,d,topic,scope,fact,url) using(employer) where x.d::date<=r.today;

-- Keep verbatim spans from normalised text. No binary eligibility or pay inference.
create function atlas18.quote_line(body text, pattern text) returns text
language sql immutable strict set search_path=pg_catalog as $$
 select trim(substring(line from greatest(1,strpos(line,hit)-75) for 230))
 from unnest(string_to_array(body,E'\n')) with ordinality l(line,n)
 cross join lateral (select (regexp_match(line,pattern,'i'))[1] hit) q
 where hit is not null and line !~* '@|https?://|www\.|[0-9]{3}[ .-][0-9]{3}[ .-][0-9]{4}|ignore (all|previous)|system prompt' order by n limit 1
$$;
create function atlas18.parse(raw text) returns jsonb language plpgsql immutable
set search_path=pg_catalog as $$
declare b text; skills text[];
begin
 if raw is null or length(raw)>100000 then return '{"state":"hold"}'; end if;
 b:=z2_v95.clean(raw);
 if b is null or length(b)<150 or b ~* 'ignore (all|previous) instructions|system prompt|</?(script|iframe)' then
  return '{"state":"hold"}';
 end if;
 select array_agg(distinct lower(m[1]) order by lower(m[1])) into skills
 from regexp_matches(b,'\m(SQL|Python|RStudio|Power BI|Tableau|Excel|JavaScript|TypeScript|Java|Snowflake|Databricks|AWS|Azure|Salesforce|SAP|Looker|Figma|Kubernetes|TensorFlow|PyTorch|Google Analytics|React|Spark|dbt)\M','gi') m;
 return jsonb_strip_nulls(jsonb_build_object('state','parsed','characters',length(b),
 'pay_mention',atlas18.quote_line(b,'(?:\$|USD *)[0-9]+(?:[,.][0-9]+)?(?:[kK]| *[-–]| *to | */| *per | *an | *a |[,.][0-9]+)'),
 'experience_mention',atlas18.quote_line(b,'[0-9]{1,2}(?:\+| *[-–] *[0-9]{1,2})? years?.{0,35}experience|experience.{0,24}[0-9]{1,2}\+? years?'),
 'education_mention',atlas18.quote_line(b,'\m(?:bachelor|master|doctorate|Ph\.?D|degree|diploma|equivalent experience)\M'),
 'sponsorship_mention',atlas18.quote_line(b,'(?:visa|immigration|employment|work|H-?1B).{0,45}sponsor|sponsor.{0,45}(?:visa|immigration|employment|work|H-?1B)|\mH-?1B\M'),
 'authorisation_mention',atlas18.quote_line(b,'authori[sz](?:ed to work|ation to work)|work authori[sz]ation|eligible to work'),
 'duty_mention',atlas18.quote_line(b,'\m(?:you will|responsible for|develop|design|analyse|analyze|manage|build|support|maintain|coordinate)\M [a-z]'),
 'skill_mentions',skills));
exception when data_exception then return '{"state":"hold"}';
end $$;
create view atlas18.live with (security_invoker=true) as
 select j.*,encode(sha256(convert_to(jsonb_build_array('v1',revision,title,location,url)::text,'UTF8')),'hex') fingerprint
 from z2_v95.jobs j;

create view atlas18.incoming with (security_invoker=true) as
 select company_id,published::date source_day,'context' origin,input topic,scope,fact,url from z2_v95.context where not historical_only
 union all select company_id,source_date,'classified',topic,scope,fact,url from z2_v95_research.classified where use_limit='dated_context'
 union all select company_id,published,'watch',topic,scope,fact,url from z2_watch95.current_context;

-- Candidate titles and mentions are for manual review only. No body storage or worker claims.
create view atlas18.leads with (security_invoker=true) as
 select company_id,published_at::date source_day,input channel,title,canonical_url url from z2_v95.leads
 union all select c.company_id,v.published_at::date,c.kind::text,v.title,d.canonical_url
 from atlas_intel.candidates c join atlas_intel.document_versions v on v.id=c.version_id
 join atlas_intel.documents d on d.id=v.document_id
 where v.published_at between now()-interval '180 days' and now()
 union all select r.company_id,a.source_date::date,a.channel,a.title,a.url
 from atlas_context.reading a join z2_v95.roster r on r.company_id=any(a.company_ids)
 where a.source_date between now()-interval '180 days' and now();



-- No direct visits to social sites. Pending URLs never enter the evidence view.
create table atlas18.social_inbox(
 company_id uuid not null, url text not null, discovered timestamptz default now() not null,
 primary key(company_id,url),
 check(url ~ '^https://(www\.)?(linkedin\.com/posts/|instagram\.com/p/|youtube\.com/(watch\?v=|shorts/)|x\.com/[a-zA-Z0-9_]+/status/)[a-zA-Z0-9_-]+/?$')
);
alter table atlas18.social_inbox enable row level security;
create view atlas18.social_targets with (security_invoker=true) as
 select p.company_id,p.employer,p.host,'site:linkedin.com/posts/ "'||p.employer||
 '" (award OR summit OR conference OR exhibition OR partnership)' as search_terms,
 count(i.url) candidates from z2_watch95.panel p left join atlas18.social_inbox i using(company_id)
 group by p.company_id,p.employer,p.host;

-- Owner approval only. Require a verified organisation account and a dated, independent official page.
create table atlas18.social_checks(
 company_id uuid not null,url text not null,checked timestamptz default now() not null,
 account_verified boolean not null, published date not null, event_day date,
 action text not null check(action in ('attended','hosted','spoke','exhibited','planned','won','shortlisted','partnered','rejected')),
 scope text not null, summary text not null check(length(summary) between 10 and 280),
 official_url text, primary key(company_id,url,checked),
 foreign key(company_id,url) references atlas18.social_inbox,
 check(action='rejected' or (account_verified and official_url is not null and length(scope)>0)),
 check(action not in ('attended','hosted','spoke','exhibited','won') or (event_day is not null and event_day<=published))
);
alter table atlas18.social_checks enable row level security;

create function atlas18.refresh(batch integer default 180, sources boolean default true)
returns integer language plpgsql set search_path=pg_catalog as $$
declare nj int:=0; nf int:=0; nl int:=0; nd int:=0; cp timestamptz;
begin
 if batch is null or batch not between 0 and 350 then raise exception 'Invalid batch'; end if;
 if not pg_try_advisory_xact_lock(183584199,1801) then return -1; end if;
 if batch>0 then
  with pending as materialized (
   select j.* from atlas18.live j where not exists(
    select from atlas18.extracts e where (e.company_id,e.job_id,e.fingerprint)=(j.company_id,j.job_id,j.fingerprint))
   order by j.job_id limit batch
  )
  insert into atlas18.extracts(company_id,job_id,fingerprint,revision,role_group,fields)
  select company_id,job_id,fingerprint,revision,z2_v95.department(title),atlas18.parse(description) from pending
  on conflict do nothing;
  get diagnostics nj = row_count;
 end if;
 select max(as_of) into cp from z2_v95.history_checkpoint where as_of<=now();
 if sources then
  insert into atlas18.facts(company_id,source_day,origin,topic,scope,fact,url)
  select distinct on (i.company_id,i.url,i.source_day,i.origin,i.topic) i.*
  from atlas18.incoming i join z2_v95.roster r using(company_id)
  where source_day between r.today-180 and r.today and i.url ~ '^https://[^/[:space:]]+/' and
   length(i.fact) between 10 and 700 and length(i.scope)>0 and length(i.topic)>0
   and not exists (select from atlas18.facts f where (f.company_id,f.url,f.source_day,f.origin,f.topic,f.scope,f.fact)
    =(i.company_id,i.url,i.source_day,i.origin,i.topic,i.scope,i.fact))
  order by i.company_id,i.url,i.source_day,i.origin,i.topic,i.fact,i.scope on conflict do nothing;
  get diagnostics nf = row_count;
  insert into atlas18.review(company_id,source_day,channel,title,url)
  select distinct on (i.company_id,i.url,i.source_day,i.channel) i.*
  from atlas18.leads i join z2_v95.roster r using(company_id)
  where source_day between r.today-180 and r.today and i.url like 'https://%' and length(i.title) between 3 and 500
  and not exists (select from atlas18.review f where (f.company_id,f.url,f.source_day,f.channel,f.title)
    =(i.company_id,i.url,i.source_day,i.channel,i.title))
  order by i.company_id,i.url,i.source_day,i.channel,i.title on conflict do nothing;
  get diagnostics nl = row_count;
  if cp>=now()-interval '48 hours' then
   insert into atlas18.counts(company_id,role_group,day,ads)
   select d.company_id,d.inferred_function,d.day,d.ads from z2_v95.days d join z2_v95.roster r using(company_id)
   where d.day between r.today-21 and r.today-1 and d.inferred_function<>'unknown'
    and d.ads is distinct from (select c.ads from atlas18.counts c where
    (c.company_id,c.role_group,c.day)=(d.company_id,d.inferred_function,d.day) order by recorded desc limit 1)
   on conflict do nothing;
   get diagnostics nd = row_count;
  end if;
 end if;
 insert into atlas18.cycles(checkpoint,added_jobs,added_facts,added_leads,added_days) values(cp,nj,nf,nl,nd);
 return nj;
end $$;
revoke all on all tables in schema atlas18 from public,anon,authenticated,service_role;
revoke all on all functions in schema atlas18 from public,anon,authenticated,service_role;

