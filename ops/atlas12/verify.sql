-- Owner read-only checks. This never triggers collection.
begin read only;
select recorded,run,result from atlas12.runs order by recorded desc limit 5;
select stage,count(*) employers from atlas12.coverage group by stage;
select employer,stage,outcomes,current_context,recent,historical,newest
from atlas12.coverage where outcomes is not null or current_context=0 order by stage,employer;
select extract(year from published) yr,count(*) candidates,count(distinct company_id) employers
from atlas12.evidence group by yr order by yr;
select kind,count(*) entries,sum(copies-1) grouped from atlas12.review group by kind;
select has_function_privilege('anon','public.atlas12_review(jsonb)','execute') anon_access,
has_function_privilege('authenticated','public.atlas12_review(jsonb)','execute') user_access,
has_function_privilege('service_role','public.atlas12_review(jsonb)','execute') collector_access;
commit;
