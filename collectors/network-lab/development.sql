-- Development only. Requires the original network_lab fixture. Never deploy via application migrations.
begin;
do $$ begin
 if (select count(*) from network_lab.inputs)<>16 or exists(select from network_lab.results)
 or to_regnamespace('hydra_ai_pilot') is not null then raise exception 'Expected empty networking lab with 16 inputs'; end if;
end $$;
create table network_lab.runs(
 run_id text primary key, model text not null, prompt_version text not null,
 dataset text not null, started timestamptz default now() not null
);
create table network_lab.assignments(
 run_id text references network_lab.runs, case_id text references network_lab.cases,
 event jsonb not null, context jsonb, primary key(run_id,case_id)
);
alter table network_lab.results alter column draft drop not null,
 add column outcome text not null check(outcome in ('passed','rejected','withheld','error')),
 add column reason text, add column attempts int not null check(attempts between 1 and 3),
 add column judge text check(judge in ('model','rules','runtime')),
 add foreign key(run_id,case_id) references network_lab.assignments;
create table network_lab.human_reviews(
 run_id text, case_id text, reviewer text not null check(length(trim(reviewer)) between 1 and 80),
 accepted boolean not null, notes text not null, scored_at timestamptz default now(),
 primary key(run_id,case_id), foreign key(run_id,case_id) references network_lab.results
);
create table network_lab.uploader(
 singleton boolean primary key check(singleton), enabled boolean default false not null,
 fingerprint text check(fingerprint ~ '^[a-f0-9]{64}$'), expires timestamptz,
 check(not enabled or (fingerprint is not null and expires is not null))
);
insert into network_lab.uploader(singleton) values(true);
alter table network_lab.runs enable row level security;
alter table network_lab.assignments enable row level security;
alter table network_lab.human_reviews enable row level security;
alter table network_lab.uploader enable row level security;
create or replace view network_lab.scorecard with (security_invoker=true) as
 select r.run_id,r.model,r.prompt_version,count(t.case_id) as submitted,
 count(*) filter(where t.outcome='passed') as passed,
 count(*) filter(where h.accepted is null) as incomplete_reviews,
 round(avg(t.duration_ms)) as mean_ms,count(*) as assigned,
 count(*)-count(t.case_id) as missing,
 count(*) filter(where outcome='withheld') as withheld,
 count(*) filter(where outcome='rejected') as rejected,
 count(*) filter(where outcome='error') as errors,
 round(100.0*count(*) filter(where outcome='passed')/count(*),2) as model_pass_pct,
 count(h.accepted) as human_reviewed,
 count(*) filter(where h.accepted) as human_passes,
 count(*) filter(where outcome='passed' and h.accepted) as both_passed,
 count(*) filter(where outcome='passed' and not h.accepted) as false_approvals,
 round(100.0*count(*) filter(where outcome='passed' and h.accepted)/count(*),2) as confirmed_pct,
 r.dataset,r.started
 from network_lab.runs r join network_lab.assignments a using(run_id)
 left join network_lab.results t using(run_id,case_id)
 left join network_lab.human_reviews h using(run_id,case_id)
 group by r.run_id;
create view network_lab.history with (security_invoker=true) as
 select s.*,passed-lag(passed) over(partition by dataset,model order by started,run_id) as delta_passes
 from network_lab.scorecard s;
revoke all on all tables in schema network_lab from public,anon,authenticated;
grant select on network_lab.runs,network_lab.assignments,network_lab.results,network_lab.human_reviews,network_lab.scorecard,network_lab.history to supabase_read_only_user;
create schema lab_gateway;
revoke all on schema lab_gateway from public,anon,authenticated;
create function lab_gateway.upload(secret text, op text, p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 rid text:=p->>'run'; cid text:=p->>'case'; status text:=p->>'outcome';
 d jsonb:=nullif(p->'draft','null'::jsonb); marks jsonb:=p->'marks'; r network_lab.runs;
 keys text[]:=array['grounded','specific_benefit','audience_fit','no_invented_details'];
 fields text[]:=array['note','question','evidence']; e jsonb; ctx jsonb; inputs jsonb; sig text;
begin
 if secret is null or secret !~ '^[0-9a-f]{64}$' or not exists(select from network_lab.uploader
  where enabled and expires>now() and fingerprint=encode(sha256(convert_to(secret,'UTF8')),'hex') for update)
 then return '{"state":"locked"}'; end if;
 if op='status' then return '{"state":"ready"}'; end if;
 if rid is null or rid !~ '^[a-z0-9_-]{1,64}$' or length(p::text)>6000 then raise exception 'Invalid run'; end if;
 select * into r from network_lab.runs where run_id=rid;
 if op='start' then
   if coalesce(p->>'model','') !~ '^[A-Za-z0-9][A-Za-z0-9_./-]{0,95}:[A-Za-z0-9][A-Za-z0-9_.-]{0,63}@[a-f0-9]{12,64}$' or coalesce(p->>'version','') !~ '^[a-z0-9_-]{1,64}$' then raise exception 'Invalid model or version'; end if;
   if r.run_id is null then
     if (select count(*) from network_lab.runs where started>now()-interval '24 hours')>=6 then raise exception 'Daily run limit'; end if;
     select jsonb_agg(to_jsonb(i) order by case_id) into inputs from network_lab.inputs i;
     if jsonb_array_length(inputs) is distinct from 16 then raise exception 'Dataset changed'; end if;
     sig=encode(sha256(convert_to(inputs::text,'UTF8')),'hex');
     insert into network_lab.runs(run_id,model,prompt_version,dataset) values(rid,p->>'model',p->>'version',sig);
     insert into network_lab.assignments select rid,i.* from jsonb_to_recordset(inputs) as i(case_id text,event jsonb,context jsonb);
   elsif r.model<>p->>'model' or r.prompt_version<>p->>'version' then raise exception 'Conflicting run'; end if;
   return jsonb_build_object('pending',coalesce((select jsonb_agg(to_jsonb(a)-'run_id' order by case_id)
    from network_lab.assignments a where a.run_id=rid and not exists(select from network_lab.results t where t.run_id=rid and t.case_id=a.case_id)),'[]'::jsonb));
 end if;
 if r.run_id is null then raise exception 'Unknown run'; end if;
 if op='summary' then return (select to_jsonb(s) from network_lab.scorecard s where s.run_id=rid); end if;
 if op is distinct from 'record' then raise exception 'Invalid action'; end if;
 select event,context into e,ctx from network_lab.assignments where run_id=rid and case_id=cid;
 if not found or status is null or status not in ('passed','rejected','withheld','error')
 or (p->>'ms')::int not between 0 and 3600000 or p->>'ms' is null
 or length(coalesce(p->>'reason',''))>250 or p-array['run','case','outcome','marks','draft','ms','reason','attempts']<>'{}'::jsonb
 then raise exception 'Invalid result'; end if;
 if ctx is not null then fields=fields||array['intro','prep','follow']; end if;
 if d is not null and (jsonb_typeof(d)<>'object' or not (d ?& fields) or d-fields<>'{}'::jsonb
 or exists(select from jsonb_each(d) j where jsonb_typeof(j.value)<>'string' or length(d->>j.key) not between 4 and 135 or d->>j.key ~* '[<>@]|https?://'))
 then raise exception 'Invalid draft'; end if;
 if status in ('passed','rejected') then
   if d is null or jsonb_typeof(marks) is distinct from 'object' or not (marks ?& keys) or marks-keys<>'{}'::jsonb
    or exists(select from jsonb_each(marks) j where jsonb_typeof(j.value)<>'boolean')
    or (status='passed') is distinct from (not exists(select from jsonb_each(marks) j where j.value='false'::jsonb))
    then raise exception 'Invalid model verdict'; end if;
   if status='passed' and (right(d->>'question',1)<>'?' or not exists(select from jsonb_array_elements_text((e->'sessions')||jsonb_build_array(e->>'title',e->>'description')) s where position((d->>'evidence') in s)>0))
    then raise exception 'Invalid evidence'; end if;
 elsif marks is not null or nullif(trim(p->>'reason'),'') is null then raise exception 'Missing failure reason'; end if;
 insert into network_lab.results(run_id,case_id,model,prompt_version,draft,duration_ms,grounded,specific_benefit,audience_fit,no_invented_details,outcome,reason,attempts,judge)
 values(rid,cid,r.model,r.prompt_version,d,(p->>'ms')::int,(marks->>'grounded')::boolean,(marks->>'specific_benefit')::boolean,
 (marks->>'audience_fit')::boolean,(marks->>'no_invented_details')::boolean,status,p->>'reason',(p->>'attempts')::int,
 case status when 'withheld' then 'rules' when 'error' then 'runtime' else 'model' end);
 return '{"state":"recorded"}';
end $$;
revoke all on function lab_gateway.upload(text,text,jsonb) from public,anon,authenticated;
grant usage on schema lab_gateway to anon;
grant execute on function lab_gateway.upload(text,text,jsonb) to anon;
create function public.lab_eval(secret text, op text, p jsonb) returns jsonb language sql security invoker set search_path='' as $$
 select lab_gateway.upload(secret,op,p)
$$;
revoke all on function public.lab_eval(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.lab_eval(text,text,jsonb) to anon;
commit;
select count(*) as inputs,(select enabled from network_lab.uploader) as enabled from network_lab.inputs;
