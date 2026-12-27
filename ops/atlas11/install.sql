-- Apply once as owner. No change to existing tables, queues or scheduled jobs.
set local lock_timeout='800ms';
create schema atlas11;
revoke all on schema atlas11 from public,anon,authenticated,service_role;
create table atlas11.panel(company_id uuid primary key,employer text unique not null,host text not null);
insert into atlas11.panel
 select company_id,employer,case employer when 'DoorDash' then 'about.doordash.com'
 when 'PlayStation Global' then 'blog.playstation.com' when 'Reddit' then 'redditinc.com'
 when 'Twitch' then 'blog.twitch.tv' else host end from z2_watch95.panel;
create table atlas11.runs(
 run text primary key, checked_at timestamptz not null default now(),
 mode text not null, states jsonb not null, sources jsonb not null, result jsonb not null
);
create table atlas11.leads(
 company_id uuid references atlas11.panel, url text not null, label text not null,
 channel text not null, seen timestamptz not null default now(), run text not null,
 primary key(company_id,url,label)
);
alter table atlas11.panel enable row level security;
alter table atlas11.runs enable row level security;
alter table atlas11.leads enable row level security;
revoke all on all tables in schema atlas11 from public,anon,authenticated,service_role;

-- Only role allowed to call this bounded append operation is the server-side collector.
create function public.atlas11_activity(req jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare
 id text:=req->>'run'; m text:=req->>'mode'; payload jsonb:=req->'rows'; summary jsonb;
 status_map jsonb; readable int; shared int; n int; social int;
begin
 if not pg_try_advisory_xact_lock(118113,111) then raise exception 'Busy'; end if;
 if id is null or id !~ '^[0-9]{1,20}-[0-9]{1,6}$' or m is null or m not in ('full','feeds')
 or octet_length(req::text)>2500000 or jsonb_array_length(payload) is distinct from 95
 or jsonb_typeof(req->'sources') is distinct from 'object' then raise exception 'Bad envelope'; end if;
 select result into summary from atlas11.runs where run=id;
 if found then return summary; end if;
 if (select count(*) from atlas11.runs where checked_at>now()-interval '24 hours')>=8
 or pg_database_size(current_database())>=440000000 or
 pg_total_relation_size('atlas11.leads')+pg_total_relation_size('atlas11.runs')>=8388608
 then raise exception 'Activity budget reached, no deletion'; end if;

 select jsonb_object_agg(p.employer,x->>'state'),count(*) filter(where (x->>'pages')::int>0)
 into status_map,readable from jsonb_array_elements(payload) x join atlas11.panel p on x->>'employer'=p.employer
 where x->>'state' in ('ok','partial','feeds','restricted','robots','excluded','offsite','oversize','unavailable')
 and jsonb_array_length(x->'items')<=12 and jsonb_array_length(x->'social')<=5
 and jsonb_array_length(coalesce(x->'extra','[]'))<=8;
 if (select count(*) from jsonb_object_keys(status_map))<>95 then raise exception 'Panel mismatch'; end if;
 select count(*) into shared from jsonb_each_text(req->'sources') s
 where s.value='read' and s.key in ('award','conference','partner','campus','fairs','press','wire');
 with batches as (
  select p.*,x from jsonb_array_elements(payload) x join atlas11.panel p on x->>'employer'=p.employer
 ), items as (
  select company_id,host,j->>'url' u,j->>'title' t,j->>'kind' k from batches
  cross join lateral jsonb_array_elements((x->'items')||coalesce(x->'extra','[]')) j
  union all select company_id,host,v,'Official site outbound link','social' from batches
  cross join lateral jsonb_array_elements_text(x->'social') v
 ), written as (
  insert into atlas11.leads(company_id,url,label,channel,run)
  select company_id,u,t,k,id from items
  where length(u)<=500 and u ~ '^https://[a-zA-Z0-9.-]+/[^[:space:]<>"\\]+$'
  and length(t) between 3 and 165 and octet_length(t)<=650 and t !~* '@|https?://|[<>[:cntrl:]]'
  and case when k='social' then u ~ '^https://(www\.)?(linkedin\.com/posts/|instagram\.com/p/|x\.com/[a-zA-Z0-9_-]+/status/|youtube\.com/(watch\?v=|shorts/))[a-zA-Z0-9_-]+/?$'
   when k in ('news','event','campus','finance','award','product','partnership') and lower(split_part(u,'/',3)) in(host,'www.'||host) then true
   else lower(split_part(u,'/',3))=case k when 'award' then 'www.ces.tech' when 'conference' then 'www.nvidia.com'
    when 'fairs' then 'career.uci.edu' when 'partner' then 'www.rubrik.com' when 'campus' then 'news.uci.edu'
    when 'press' then 'www.prnewswire.com' when 'wire' then 'www.globenewswire.com' end end
  on conflict do nothing returning channel
 ) select count(*),count(*) filter(where channel='social') into n,social from written;
 summary:=jsonb_build_object('checked',95,'readable',readable,'shared',shared,'inserted',n,'social',social);
 insert into atlas11.runs(run,mode,states,sources,result) values(id,m,status_map,req->'sources',summary);
 if pg_total_relation_size('atlas11.leads')+pg_total_relation_size('atlas11.runs')>8388608 then
  raise exception 'Storage cap, run rolled back'; end if;
 return summary;
end $$;
revoke all on function public.atlas11_activity(jsonb) from public,anon,authenticated;
grant execute on function public.atlas11_activity(jsonb) to service_role;

create view atlas11.coverage with (security_invoker=true) as
with recent as (select states,checked_at from atlas11.runs where mode='full' order by checked_at desc limit 1)
select p.company_id,p.employer,r.checked_at,r.states->>p.employer as last_check,
count(l.url) candidates,count(l.url) filter(where channel='social') outbound_posts,max(l.seen) last_new
from atlas11.panel p left join recent r on true left join atlas11.leads l using(company_id)
group by p.company_id,p.employer,r.checked_at,r.states->>p.employer;
revoke all on atlas11.coverage from public,anon,authenticated,service_role;
