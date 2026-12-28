-- Owner-only console. Keep outputs private.
select * from atlas18.coverage order by dated_sources,ready desc;
select * from atlas18.cycles order by started desc limit 10;
select * from atlas18.momentum order by company_id,role_group,window_days;
select * from atlas18.social_targets order by candidates,employer;

-- URL hints prioritise human review only. They never supply an event date or outcome.
select r.employer,r.host,i.url,i.discovered,
 case when i.url ~* 'award|winner|certif|honou?r|recognition' then 'check award, recipient and category'
 when i.url ~* 'summit|confere|event|expo|forward|techweek|convention' then 'check date and participation'
 else 'check organisation, date and topic' end as review_task
from atlas18.social_inbox i join z2_watch95.panel r using(company_id)
where not exists(select from atlas18.social_checks c where (c.company_id,c.url)=(i.company_id,i.url))
order by r.employer,i.discovered;

-- Parameterised statements for trusted owner tooling, never execute pasted post text.
-- insert into atlas18.social_inbox(company_id,url) values ($1,$2) on conflict do nothing;
-- insert into atlas18.social_checks(company_id,url,account_verified,published,event_day,action,scope,summary,official_url)
-- values ($1,$2,$3,$4,$5,$6,$7,$8,$9);
-- select packet from atlas18.packets where company_id=$1 and job_id=$2 and state='parsed';

