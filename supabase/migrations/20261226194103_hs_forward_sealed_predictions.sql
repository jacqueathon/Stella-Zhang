-- Private shadow ledger. No writes or foreign keys to other pipelines.
set local lock_timeout='1s';
create schema hs_forward;
revoke all on schema hs_forward from public,anon,authenticated,service_role;
create table hs_forward.snapshots(
 id bigint generated always as identity primary key,
 captured timestamptz not null default statement_timestamp(),
 refreshed timestamptz not null unique,
 inputs jsonb not null,
 model jsonb not null
);
create table hs_forward.forecasts(
 snapshot bigint not null references hs_forward.snapshots,
 employer text not null, origin date not null, target date not null,
 issued timestamptz not null, sealed timestamptz not null default statement_timestamp(),
 probability numeric not null check(probability between 0 and 1),
 baseline numeric not null check(baseline between 0 and 1),
 samples bigint not null check(samples>0),
 primary key(employer,origin,target,snapshot),
 check(target>origin and issued<=sealed and sealed<(target::timestamp at time zone 'America/Los_Angeles'))
);
create table hs_forward.results(
 employer text not null,target date not null,graded timestamptz not null default statement_timestamp(),
 source_at timestamptz not null,ads integer not null,breadth integer not null,median numeric not null,
 wave boolean not null,inputs jsonb not null,
 primary key(employer,target),
 check(source_at>=((target+interval '3 months 14 days') at time zone 'America/Los_Angeles') and graded>=source_at)
);
create table hs_forward.checks(
 checked timestamptz primary key default statement_timestamp(),state text not null,
 appended integer not null,graded integer not null
);
alter table hs_forward.snapshots enable row level security;
alter table hs_forward.forecasts enable row level security;
alter table hs_forward.results enable row level security;
alter table hs_forward.checks enable row level security;

-- One consistent read, with an independent recomputation check before sealing.
create function hs_forward.source_batch() returns jsonb language sql stable
set search_path='' set jit=off as $$
 with anchor as (
   select date_trunc('quarter',statement_timestamp() at time zone 'America/Los_Angeles')::date q
 ), candidates as materialized (
   select i.*,coalesce(i.probability=round(s.estimate,5) and i.baseline=s.prior and i.samples=s.train_n,false) matches
   from atlas_auto.issued i join anchor a on i.origin=a.q
   left join atlas_auto.score((select q from anchor)) s on s.employer=i.employer and s.target=i.target
   where i.active and i.target>a.q
 )
 select jsonb_build_object('refreshed',l.refreshed,
   'model',jsonb_build_object('score',pg_get_functiondef('atlas_auto.score(date)'::regprocedure),
     'windows',pg_get_viewdef('atlas_auto.windows'::regclass),
     'wave',(select prosrc from pg_proc where pronamespace='atlas_forecast'::regnamespace and proname='wave')),
   'inputs',(select jsonb_agg(jsonb_build_array(employer,q,ads,breadth,outcome) order by employer,q)
             from atlas_auto.windows where q<(select q from anchor)),
   'candidates',(select jsonb_agg(c) from candidates c))
 from atlas_auto.latest l where l.id and l.refreshed between statement_timestamp()-interval '30 hours' and statement_timestamp()
 and l.refreshed>=((select q from anchor)::timestamp at time zone 'America/Los_Angeles')
$$;

create function hs_forward.capture() returns text language plpgsql
set search_path='' set jit=off set lock_timeout='1s' as $$
declare
 batch jsonb;
 state text:='No fresh source';
 added int:=0;
 scored int:=0;
 stamp timestamptz;
begin
 if not pg_try_advisory_xact_lock(762412,10) then return 'Already checking';end if;
 if pg_database_size(current_database())>=325000000 then
   state:='Storage guard';
 else
   batch:=hs_forward.source_batch();
   stamp:=(batch->>'refreshed')::timestamptz;
   if stamp is not null then
     if batch->>'candidates' is null then
       state:='No eligible forecasts';
     elsif exists(select from jsonb_array_elements(batch->'candidates') c
                  where not (c->>'matches')::boolean or (c->>'issued_at')::timestamptz<>stamp) then
       state:='Source mismatch';
     else
       with changed as (
         select c.* from jsonb_to_recordset(batch->'candidates') c(
          employer text,origin date,target date,issued_at timestamptz,probability numeric,baseline numeric,samples bigint)
         left join lateral (
          select f.snapshot,f.probability,f.baseline,f.samples from hs_forward.forecasts f
          where f.employer=c.employer and f.origin=c.origin and f.target=c.target
          order by f.snapshot desc limit 1
         ) prev on true
         left join hs_forward.snapshots old on old.id=prev.snapshot
         where (prev.probability,prev.baseline,prev.samples,old.inputs,old.model)
           is distinct from (c.probability,c.baseline,c.samples,batch->'inputs',batch->'model')
       ), saved as (
         insert into hs_forward.snapshots(refreshed,inputs,model)
         select stamp,batch->'inputs',batch->'model' where exists(select from changed)
         on conflict do nothing returning id
       )
       insert into hs_forward.forecasts(snapshot,employer,origin,target,issued,probability,baseline,samples)
       select id,employer,origin,target,issued_at,probability,baseline,samples from saved cross join changed;
       get diagnostics added=row_count;
       state:=case when added=0 then 'Unchanged' else 'Sealed' end;
     end if;
     -- Freeze the first complete covered posting window after the reporting lag.
     -- Use the issued model's own panel, never impute a missing quarter.
     insert into hs_forward.results(employer,target,source_at,ads,breadth,median,wave,inputs)
     select due.employer,due.target,stamp,p.ads,p.breadth,h.med,
       p.ads>=10 and p.breadth>=3 and p.ads>=1.25*h.med,h.history
     from (select distinct employer,target from hs_forward.forecasts
           where ((target+interval '3 months 14 days') at time zone 'America/Los_Angeles')<=stamp) due
     join atlas_auto.panel p on p.employer=due.employer and p.q=due.target and p.active
     cross join lateral (
       select percentile_cont(0.5) within group(order by x.ads)::numeric med,
         jsonb_agg(jsonb_build_array(x.q,x.ads,x.breadth) order by x.q) history
       from atlas_auto.panel x where x.active and x.employer=p.employer
       and x.q>=p.q-interval '1 year' and x.q<p.q having count(distinct x.q)=4
     ) h
     where exists(select from atlas_auto.latest l where l.id and l.refreshed=stamp)
     on conflict do nothing;
     get diagnostics scored=row_count;
   end if;
 end if;
 insert into hs_forward.checks(state,appended,graded) values(state,added,scored) on conflict do nothing;
 return state;
end $$;

-- One primary prediction per employer, origin and target, even if later revised.
create view hs_forward.first_issues as
select distinct on(employer,origin,target) f.*,
 count(*) over(partition by employer,origin,target)-1 as revisions
from hs_forward.forecasts f order by employer,origin,target,snapshot;

create function public.hs_forward_tracker_v1() returns jsonb language plpgsql stable
security definer set search_path='' set jit=off as $$
begin
 if not exists(select from hs_ops_monitor.readers where user_id=auth.uid()) then
   raise exception 'Restricted' using errcode='42501';
 end if;
 return (
   select jsonb_build_object(
    'check',(select to_jsonb(c) from hs_forward.checks c order by checked desc limit 1),
    'rows',coalesce((select jsonb_agg(jsonb_build_object('company',f.employer,
      'origin',f.origin,'target',f.target,'issued',f.issued,'sealed',f.sealed,
      'probability',f.probability,'baseline',f.baseline,'samples',f.samples,
      'revisions',f.revisions,'wave',r.wave,'graded',r.graded,
      'ads',r.ads,'breadth',r.breadth,'median',r.median,
      'eligible',(f.target+interval '3 months 14 days')::date,
      'status',case when r.wave is not null then 'Scored'
        when now() at time zone 'America/Los_Angeles'<f.target then 'Locked'
        when now() at time zone 'America/Los_Angeles'<f.target+interval '3 months' then 'In progress'
        when now() at time zone 'America/Los_Angeles'<f.target+interval '3 months 14 days' then 'Reporting lag'
        else 'Waiting for evidence' end) order by f.target,f.origin,f.employer)
      from hs_forward.first_issues f left join hs_forward.results r using(employer,target)),'[]'::jsonb)
   )
 );
end $$;
revoke all on all tables in schema hs_forward from public,anon,authenticated,service_role;
revoke all on all functions in schema hs_forward from public,anon,authenticated,service_role;
revoke all on function public.hs_forward_tracker_v1() from public,anon,authenticated,service_role;
grant execute on function public.hs_forward_tracker_v1() to authenticated;

-- Independent daily check. Only reads already refreshed data.
select cron.schedule('hs-forward-v1','24 19 * * *','select hs_forward.capture()');
select hs_forward.capture();
