-- Development only. Apply explicitly to an empty pilot schema.
begin;
create schema net42;
revoke all on schema net42 from public;
set local search_path=net42,pg_catalog;
create table access_list(uid uuid primary key, level text not null check(level in ('admin','reviewer')));
create table config(id boolean primary key default true check(id), sample int not null default 5 check(sample between 0 and 100));
insert into config default values;
create table employers(company text primary key, facts jsonb not null, checked timestamptz default now());
create table people(id text primary key, card jsonb not null, status text not null, publication text default 'hold' check(publication in ('hold','eligible','blocked')), version int default 1, refresh_at timestamptz, updated timestamptz default now());
create table evidence(person text references people, url text, publisher text not null, observed date, published date, claims jsonb, rights boolean default false, primary key(person,url));
create table history(person text references people, version int, card jsonb, recorded timestamptz default now(), primary key(person,version));
create table work(id bigint generated always as identity primary key, company text, person text references people, kind text, priority int default 0, state text default 'ready', worker text, lease timestamptz, heartbeat timestamptz, tries int default 0, due timestamptz default now(), checkpoint jsonb default '{}', failure text, tx uuid unique, created timestamptz default now(), finished timestamptz);
create unique index live_work on work(company,coalesce(person,''),kind) where state in ('ready','busy');
create index work_due on work(state,due,priority desc);
create table queue(person text primary key references people, stage text default 'first', due timestamptz default now(), owner_id uuid unique, lease timestamptz, started timestamptz, original uuid, second_tx uuid, priority int default 0);
create index due_queue on queue(due,priority desc);
create table audit(tx uuid primary key, actor uuid not null, person text, action text, before_state jsonb, after_state jsonb, prior_queue jsonb, stamp timestamptz default clock_timestamp(), seconds numeric, basis text, reverses uuid unique references audit);
create index reviewer_time on audit(actor,stamp desc);
create table deferred(actor uuid,person text,until_at timestamptz,primary key(actor,person));
create table approved(person text references people, field text, val text, source text, valid_until date, primary key(person,field),foreign key(person,source) references evidence(person,url));
create view shared with(security_invoker=true) as
 select p.id,jsonb_object_agg(a.field,a.val) facts from people p join approved a on a.person=p.id
 join evidence e on e.person=p.id and e.url=a.source
 where p.status in ('verified','manual') and p.card->>'ProfileStatus'='Reviewer matched' and p.card->>'LinkedIn' ~ '^https://www[.]linkedin[.]com/in/[A-Za-z0-9_-]{1,100}/?$' and not exists(select from queue where person=p.id) and p.publication='eligible' and p.refresh_at>now() and e.rights and a.valid_until>=current_date
 and a.field in ('Name','Employer','Title','Department','UCI','City','Website','LinkedIn') and e.claims->>a.field=a.val and p.card->>a.field=a.val
 group by p.id having count(*) filter(where a.field in ('Name','Employer','Title','LinkedIn'))=4;
do $$declare t text;begin
 for t in select tablename from pg_tables where schemaname='net42' loop
 execute format('alter table net42.%I enable row level security',t);
 end loop;
end$$;
revoke all on all tables in schema net42 from public,anon,authenticated;
-- Worker interface. Provision a dedicated NOLOGIN group in the isolated project only.
create table net42.sources(company text references net42.employers, url text primary key, publisher text not null, allowed boolean not null default false, checked timestamptz, result text, next_due timestamptz default now());
create table net42.proposals(company text, name text, title text, url text references net42.sources, attributed_url text, observed timestamptz default now(),state text default 'evidence collected',primary key(company,name,title,url));
create table net42.observations(work_id bigint references net42.work, url text, observed timestamptz default now(), result text, bytes int,primary key(work_id,url));
alter table net42.sources enable row level security;
alter table net42.proposals enable row level security;
alter table net42.observations enable row level security;
create index evidence_url42 on net42.evidence(url);
create index person_name42 on net42.people(lower(card->>'Name'),lower(card->>'Employer'));
create function net42.worker_setup() returns void language plpgsql security invoker set search_path=pg_catalog,net42 as $$
begin
 insert into work(company,kind,priority,checkpoint)
 select company,'source:'||url,10,jsonb_build_object('url',url) from sources where allowed and next_due<=now() on conflict do nothing;
 insert into work(company,person,kind,priority)
 select card->>'Employer',id,'cross-check',5 from people where refresh_at<=now() and status<>'rejected' and not exists(select from queue where person=id) on conflict do nothing;
 insert into queue(person) select id from people where status='inconclusive' and refresh_at<=now() on conflict do nothing;
end$$;
revoke all on function net42.worker_setup() from public;
create function net42.review(req jsonb) returns jsonb language plpgsql security definer set search_path=pg_catalog,net42 as $$
declare
 u uuid:=auth.uid(); lvl text; op text:=req->>'op'; tid uuid:=(req->>'tx')::uuid;
 pid text:=req->>'id'; val text:=trim(req->>'value'); q queue; p people; prior people; old audit; firstvote audit; original_queue queue;
 profile_url text:=nullif(trim(req->>'profile'),''); c jsonb; next_status text; sample_rate int; result jsonb; target uuid; ismatch boolean; worktype text;
begin
 if u is null or (req ? 'account' and req->>'account' is distinct from u::text) then raise exception 'denied' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,42));
 select level into lvl from access_list where uid=u for share;
 if lvl is null then raise exception 'denied' using errcode='42501';end if;
 if op='stats' then
 select jsonb_build_object('role',lvl,'uid',u,'rate',(select sample from config),
 'remaining',(select count(*) from queue where due<=now()),'active',(select count(*) from queue where lease>now()),
 'mine',(select count(*) from audit where actor=u and stamp>=date_trunc('day',now()) and action in ('1','2','3','4','5','6') and not exists(select from audit b where b.reverses=audit.tx)),
 'recent',(select jsonb_agg(r) from (select action,stamp,seconds from audit where actor=u order by stamp desc limit 5) r),
 'team',(select jsonb_agg(r) from (select case when lvl='admin' or actor=u then actor end reviewer,count(*) n,round(avg(seconds),1) mean,
 count(*) filter(where stamp>now()-interval '1 hour') hourly,count(*) filter(where action in ('2','4')) corrections,count(*) filter(where action='3') rejected,
 count(*) filter(where prior_queue->>'stage'='second') qc,count(*) filter(where prior_queue->>'stage'='second' and after_state->>'status'<>'conflict') agreed
 from audit a where action in ('1','2','3','4','5','6') and not exists(select from audit b where b.reverses=a.tx)
 and not exists(select from queue where original=a.tx or second_tx=a.tx) group by 1) r),
 'quality',case when lvl='admin' then (select jsonb_agg(r) from (
 select v.actor reviewer,count(*) judged,count(*) filter(where v.action=d.action and
 (v.after_state#>>'{card,Employer}',v.after_state#>>'{card,Title}',v.after_state#>>'{card,ProfileStatus}',v.after_state#>>'{card,LinkedIn}')
 is not distinct from (d.after_state#>>'{card,Employer}',d.after_state#>>'{card,Title}',d.after_state#>>'{card,ProfileStatus}',d.after_state#>>'{card,LinkedIn}')) correct
 from audit d join audit v on v.tx in ((d.prior_queue->>'original')::uuid,(d.prior_queue->>'second_tx')::uuid)
 where d.prior_queue->>'stage'='resolve' and d.action in ('1','2','3','4') and d.actor<>v.actor
 and not exists(select from audit b where b.reverses in (d.tx,v.tx)) group by v.actor) r) end,
 'accounts',case when lvl='admin' then (select jsonb_agg(a) from access_list a) end,
 'conflicts',(select count(*) from queue where stage='resolve'),
 'tasks',(select jsonb_object_agg(state,n) from (select state,count(*) n from work group by state) r),
 'bytes',(select sum(pg_total_relation_size(oid)) from pg_class where relnamespace='net42'::regnamespace and relkind='r'),
 'coverage',(select jsonb_agg(jsonb_build_object('company',company,'jobs',facts->'jobs','industry',facts->'industry')) from employers),
 'rows',(select jsonb_agg(jsonb_build_object('name',card->>'Name','title',card->>'Title','url',card->>'LinkedIn','source',card->>'ProfileSource','profile',card->>'ProfileStatus','score',card->>'Score','company',card->>'Employer','status',status,'dept',card->>'Department','level',card->>'Seniority','city',card->>'City','school',card->>'University','confidence',card->>'Confidence','fresh',card->>'Freshness','activity',card->>'Recruitment','link',coalesce(card->>'LinkedIn','')<>'','origin',card->>'Origin','uci',card->>'UCI','authority',card->>'Hiring manager','jobs',jsonb_array_length(coalesce(card->'Jobs','[]')),'due',refresh_at)) from people where not exists(select from queue where person=people.id and stage in ('second','resolve')))
 ) into result;
 return result;
 end if;
 if op='claim' then
 update queue set owner_id=null,started=null,lease=null where lease<=now();
 select * into q from queue where owner_id=u for update;
 if not found then
 select a.* into q from queue a where a.owner_id is null and due<=now() and (stage<>'resolve' or lvl='admin')
 and (stage<>'second' or not exists(select from audit where tx=a.original and actor=u))
 and not exists(select from deferred where actor=u and person=a.person and until_at>now())
 order by (stage='resolve') desc,priority desc,due,person for update skip locked limit 1;
 end if;
 if q.person is null then return jsonb_build_object('role',lvl,'uid',u);end if;
 update queue set owner_id=u,lease=now()+interval '3 minutes',started=coalesce(started,now()) where person=q.person;
 select * into p from people where id=q.person;
 c=p.card;
 if q.stage='second' then select before_state->'card' into c from audit where tx=q.original;end if;
 return jsonb_build_object('uid',u,'role',lvl,'id',p.id,'version',p.version,'stage',q.stage,'card',c,
 'dispute',case when q.stage='resolve' and lvl='admin' then (select jsonb_agg(jsonb_build_object('choice',action,'profile',after_state#>>'{card,LinkedIn}','company',after_state#>>'{card,Employer}','title',after_state#>>'{card,Title}')) from audit where tx in(q.original,q.second_tx)) end,
 'upcoming',(select jsonb_agg(r) from (select b.card->>'Employer' company,b.card->>'Department' department from queue a join people b on b.id=a.person where a.owner_id is null and a.due<=now() and a.stage='first' order by a.priority desc,a.due,a.person limit 5) r));
 end if;
 if op='renew' then
 update queue set lease=now()+interval '3 minutes' where owner_id=u and person=pid and lease>now() and exists(select from people where id=pid and version=(req->>'version')::int);
 if not found then raise exception 'lease lost';end if;return '{"ok":true}';
 end if;
 if tid is null then raise exception 'transaction required';end if;
 select * into old from audit where tx=tid;
 if found then
 if old.actor<>u or old.action<>op or old.person is distinct from pid then raise exception 'collision';end if;
 return jsonb_build_object('ok',true,'tx',tid);
 end if;
 if op in ('grant','revoke','sample','secondary') then
 if lvl<>'admin' then raise exception 'denied' using errcode='42501';end if;
 if op='sample' then update config set sample=val::int;
 elsif op='secondary' then
 select * into old from audit a where person=pid and action in ('1','2','3','4','5','6') and not exists(select from audit where reverses=a.tx) order by stamp desc limit 1;
 if not found or not exists(select from people where id=pid and version=(old.after_state->>'version')::int) then raise exception 'no current vote';end if;
 insert into queue(person,stage,original) values(pid,'second',old.tx);
 else
 target=val::uuid;
 if op='grant' then insert into access_list values(target,'reviewer') on conflict do nothing;
 else delete from access_list where uid=target and level='reviewer';
 if found then update queue set owner_id=null,lease=null,started=null where owner_id=target;end if;
 end if;
 end if;
 insert into audit(tx,actor,person,action,after_state,basis) values(tid,u,pid,op,jsonb_build_object('value',val),'administration');
 return '{"ok":true}';
 end if;
 if op='undo' then
 select * into old from audit a where actor=u and stamp>now()-interval '15 minutes' and action in ('1','2','3','4','5','6','skip') and not exists(select from audit where reverses=a.tx) order by stamp desc limit 1;
 if not found or old.person is distinct from pid or old.tx is distinct from (req->>'previous')::uuid then raise exception 'undo unavailable';end if;
 select * into q from queue where person=pid for update;
 if q.owner_id is not null and q.owner_id<>u and q.lease>now() then raise exception 'in review';end if;
 select * into p from people where id=pid for update;
 if p.version<>(old.after_state->>'version')::int or exists(select from work where tx=old.tx and state<>'ready') then raise exception 'later activity';end if;
 update work set state='cancelled' where tx=old.tx;
 delete from deferred where person=pid and actor=u;
 update queue set owner_id=null,started=null,lease=null where owner_id=u;
 delete from queue where person=pid;
 original_queue=jsonb_populate_record(null::queue,old.prior_queue);
 original_queue.lease=now()+interval '3 minutes';original_queue.started=now();
 insert into queue select original_queue.*;
 prior=jsonb_populate_record(null::people,old.before_state);
 update people set card=prior.card,status=prior.status,publication='hold',refresh_at=prior.refresh_at,version=version+1,updated=now() where id=pid returning * into prior;
 insert into audit(tx,actor,person,action,before_state,after_state,prior_queue,reverses,basis) values(tid,u,pid,op,to_jsonb(p),to_jsonb(prior),to_jsonb(q),old.tx,'reversal');
 return '{"ok":true}';
 end if;
 if op is null or op not in ('1','2','3','4','5','6','skip') then raise exception 'invalid action';end if;
 select * into q from queue where owner_id=u and person=pid and lease>clock_timestamp() for update;
 if not found or (q.stage='resolve' and lvl<>'admin') then raise exception 'lease lost';end if;
 select * into p from people where id=pid for update;
 if p.version is distinct from (req->>'version')::int then raise exception 'stale';end if;
 if op in ('2','4') and (val is null or length(val) not between 2 and 140 or val ~ '[<>@[:cntrl:]]') then raise exception 'invalid correction';end if;
 c=p.card;
 if q.stage in ('second','resolve') then
 select * into firstvote from audit where tx=q.original;
 if q.stage='second' and firstvote.actor=u then raise exception 'independent review required';end if;
 c=firstvote.before_state->'card';
 end if;
 if profile_url is not null then
 if op not in ('1','2','4','5') or profile_url !~ '^https://www[.]linkedin[.]com/in/[A-Za-z0-9_-]{1,100}$' then
 return jsonb_build_object('ok',false,'invalid','Use a direct LinkedIn profile and a compatible decision.');
 end if;
 perform pg_advisory_xact_lock(hashtextextended(lower(profile_url),42));
 if exists(select from people where id<>pid and lower(rtrim(card->>'LinkedIn','/'))=lower(profile_url)) then
 return jsonb_build_object('ok',false,'invalid','That profile already belongs to another record. Check the URL or use 6 to flag a duplicate.');
 end if;
 if lower(profile_url) is distinct from lower(rtrim(c->>'LinkedIn','/')) then
 c=c||jsonb_build_object('LinkedIn',profile_url,'ProfileSource','','ProfileStatus','Reviewer supplied, check needed');
 end if;
 end if;
 if op='skip' then
 insert into deferred values(u,pid,now()+interval '8 hours') on conflict(actor,person) do update set until_at=excluded.until_at;
 update queue set owner_id=null,started=null,lease=null where person=pid;
 prior=p;
 else
 next_status=case op when '1' then 'manual' when '2' then 'changed' when '3' then 'rejected' when '4' then 'corrected' when '5' then 'inconclusive' else 'duplicate check' end;
 if op='2' then c=c||jsonb_build_object('Employer',val,'Previous',c->>'Employer','Title','Unknown','Jobs','[]'::jsonb,'City','Unknown');end if;
 if op='4' then c=c||jsonb_build_object('Title',val);end if;
 if op in ('2','4') then
 c=c||jsonb_build_object('Department',case when val~*'recruit|talent' and op='4' then 'Talent acquisition' when val~*'analyst|data' and op='4' then 'Analytics' when val~*'marketing' and op='4' then 'Marketing' else 'Unknown' end,'Seniority','Unknown','Hiring manager','Unknown','Recruitment','Unknown','Confidence','Review','Score',null,'Assessments','{}'::jsonb);
 end if;
 if op='1' and req->>'matched'='true' and c->>'LinkedIn' ~ '^https://www[.]linkedin[.]com/in/[A-Za-z0-9_-]{1,100}/?$' then
 c=c||'{"ProfileStatus":"Reviewer matched"}'::jsonb;
 end if;
 if op='1' then c=jsonb_set(c,'{Assessments}',coalesce(c->'Assessments','{}')||'{"identity":"Manual","employment":"Manual"}');end if;
 delete from queue where person=pid;
 select sample into sample_rate from config;
 if q.stage='second' then
 ismatch=firstvote.action=op and lower(rtrim(firstvote.after_state#>>'{card,LinkedIn}','/')) is not distinct from lower(rtrim(c->>'LinkedIn','/')) and (op<>'1' or firstvote.after_state#>>'{card,ProfileStatus}' is not distinct from c->>'ProfileStatus') and (op not in ('2','4') or lower(firstvote.after_state#>>'{card,Employer}')=lower(c->>'Employer') and lower(firstvote.after_state#>>'{card,Title}')=lower(c->>'Title'));
 if not ismatch then
 next_status='conflict';
 insert into queue(person,stage,original,second_tx,priority) values(pid,'resolve',q.original,tid,1000);
 end if;
 elsif q.stage='first' and random()*100<sample_rate then
 insert into queue(person,stage,original,priority) values(pid,'second',tid,q.priority);
 end if;
 if op in ('2','3','4','5','6') and not exists(select from queue where person=pid) then
 worktype=case op when '3' then 'replacement' when '6' then 'duplicate' else 'cross-check' end;
 insert into work(company,person,kind,tx,due) values(c->>'Employer',pid,worktype,tid,now()+interval '15 minutes') on conflict do nothing;
 end if;
 insert into history values(pid,p.version,p.card,now());
 update people set card=c,status=next_status,version=version+1,updated=now(),publication=case when op='3' then 'blocked' else 'hold' end,
 refresh_at=case when op='3' then null when op='5' then now()+interval '14 days' when c->>'Department'='Talent acquisition' then now()+interval '30 days' else now()+interval '90 days' end where id=pid returning * into prior;
 end if;
 insert into audit(tx,actor,person,action,before_state,after_state,prior_queue,seconds,basis)
 values(tid,u,pid,op,to_jsonb(p),to_jsonb(prior),to_jsonb(q),greatest(0,extract(epoch from clock_timestamp()-q.started)),case when profile_url is not null then 'reviewer supplied profile' else coalesce(p.card->>'Source','manual check') end);
 return jsonb_build_object('ok',true,'tx',tid);
end$$;
create function public.net42_review(req jsonb) returns jsonb language sql security invoker set search_path='' as $$select net42.review(req)$$;
revoke all on function public.net42_review(jsonb),net42.review(jsonb) from public,anon;
grant usage on schema net42 to authenticated;
grant execute on function public.net42_review(jsonb),net42.review(jsonb) to authenticated;
commit;
