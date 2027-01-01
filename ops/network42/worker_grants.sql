-- Optional isolated scanner only. Grant no access to accounts or audit.
begin;
create role net42_worker nologin nosuperuser nocreatedb nocreaterole noinherit nobypassrls;
grant usage on schema net42 to net42_worker;
grant execute on function net42.worker_setup() to net42_worker;
grant select on net42.sources,net42.people,net42.evidence,net42.work to net42_worker;
grant update(checked,result,next_due) on net42.sources to net42_worker;
grant insert on net42.proposals,net42.observations,net42.work to net42_worker;
grant update(worker,state,heartbeat,lease,tries,checkpoint,failure,finished,due) on net42.work to net42_worker;
create policy approved_urls on net42.sources to net42_worker using (allowed) with check(allowed);
create policy people_scan on net42.people for select to net42_worker using(true);
create policy evidence_scan on net42.evidence for select to net42_worker using(true);
create policy submit_source on net42.proposals for insert to net42_worker with check(exists(select from net42.sources s where s.allowed and s.url=proposals.url and s.company=proposals.company));
create policy record_fetch on net42.observations for insert to net42_worker with check(true);
create policy scan_work on net42.work to net42_worker using(kind like 'source:%') with check(kind like 'source:%' or kind='cross-check');
-- Allow maintenance, with no arguments or dynamic SQL.
alter function net42.worker_setup() security definer;
commit;
