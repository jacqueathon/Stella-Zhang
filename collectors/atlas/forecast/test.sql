-- Run together in an isolated test database after installing. Never commit fixtures.
begin;
delete from atlas_forecast.panel;
do $test$
declare origin date:='2026-10-01'; demo uuid:='10000000-0000-0000-0000-000000000001'; a record;
begin
 if not atlas_forecast.wave(10,3,8) or atlas_forecast.wave(9,4,5) or atlas_forecast.wave(10,2,8) or atlas_forecast.wave(10,3,9) then raise exception 'threshold';end if;
 if atlas_forecast.role_id('Marketing Manager')<>0 or atlas_forecast.role_id('Financial Analyst')<>2 or atlas_forecast.role_id('Software Developer')<>22 or atlas_forecast.role_id('unknown')<>-1 then raise exception 'roles';end if;
 insert into atlas_forecast.panel values
 ('covered',demo,'Synthetic','2025-01-01',8,3),
 ('covered',demo,'Synthetic','2025-04-01',8,3),
 ('covered',demo,'Synthetic','2025-07-01',8,3),
 ('covered',demo,'Synthetic','2025-10-01',8,3),
 ('covered',demo,'Synthetic','2026-01-01',10,3),
 ('covered',demo,'Synthetic','2026-04-01',7,1),
 ('covered',demo,'Synthetic','2026-07-01',18,3);
 select * into strict a from atlas_forecast.score(origin) where company_id=demo and horizon=1 and target='2026-04-01';
 if a.train_n<>1 or a.outcome is distinct from false or a.estimate is null or a.estimate not between 0 and 1 then raise exception 'out of time fit';end if;
 update atlas_forecast.panel set ads=90,breadth=4 where company_id=demo and q>='2026-04-01';
 if not exists(select from atlas_forecast.score(origin) where company_id=demo and horizon=1 and target='2026-04-01' and estimate=a.estimate and outcome) then raise exception 'future leakage';end if;
 delete from atlas_forecast.panel where company_id=demo and q='2025-10-01';
 if exists(select from atlas_forecast.windows where company_id=demo and outcome is not null) then raise exception 'calendar gap';end if;
 if exists(select from atlas_forecast.runs r,jsonb_array_elements(r.predictions) p where (p->>'reviewed')::boolean or (p->>'calibrated')::boolean or (p->>'estimate')::numeric not between 0 and 1) then raise exception 'publication guard'; end if;
end $test$;
rollback;
