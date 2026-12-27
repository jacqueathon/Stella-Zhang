-- Export each single JSON value into a private working directory in the order shown.
begin isolation level repeatable read read only;
-- gaps.json
select json_agg(x order by employer,reported,identity_key) from (
 select f.employer,f.place,f.reported,f.identity_key,f.file_sha,f.source,c.q
 from hs_supplement.facts f join hs_supplement.cells c
 on f.employer=c.employer and date_trunc('quarter',f.reported)::date=c.q
 where c.state='Gap with a lead' and (f.source<>'arshkon/linkedin-job-postings'
 or not exists(select from hs_vault.history v where v.source='kaggle/arshkon/linkedin-job-postings'
 and v.native=f.identity_key))
) x;
-- targets.json
select json_agg(x order by name) from (select name,aliases from atlas_top.targets) x;
-- vault.json
select json_agg(x) from (select distinct native from hs_vault.history
 where source='kaggle/arshkon/linkedin-job-postings') x;
rollback;
