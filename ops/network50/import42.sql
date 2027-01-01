-- Optional owner-run snapshot. Review permissions and scope before use.
-- Replace the empty allowlist with approved person IDs. No writes to net42.
with permitted as (
  select p.id,p.version,p.card,e.claims,
    row_number() over(partition by p.id order by e.observed desc,e.url) as n
  from net42.people p join net42.evidence e on p.id=e.person
  where p.id=any(array[]::text[]) and e.rights is true
    and e.observed between current_date-90 and current_date
    and p.publication <> 'blocked' and p.version>0
), snapshots as (
  select id,version,
    jsonb_build_object('card',jsonb_build_object('Name',card->'Name','Employer',card->'Employer','Title',card->'Title'),
      'claims',jsonb_agg(jsonb_build_object('Name',claims->'Name','Employer',claims->'Employer','Title',claims->'Title') order by n)) payload
  from permitted where n<=4 group by id,version,card
)
insert into net50.jobs(person,version,payload)
select id,version,payload from snapshots where octet_length(payload::text)<=16000
on conflict(person,version) do nothing;
