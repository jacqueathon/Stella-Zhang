-- Operator only. Supply the reviewed private batch in a single transaction.
-- Keep the completed template and all drafts out of source control.
do $release$
declare
  batch constant jsonb := $edition$APPROVED_JSON$edition$::jsonb;
  released integer;
begin
  if jsonb_array_length(batch)<>86 or (select count(*) from hydra_intel.edition_v30)<>10
    then raise exception 'Expected 86 new editions and ten pilot editions'; end if;

  insert into hydra_intel.rollout_v30 (company_id,employer,website,revision,edition)
  select r.company_id,r.employer,c.website,r.revision,item->'edition'
  from hydra_intel.review_input_v25 r
  join public.companies c on c.id=r.company_id and c.name=r.employer
  join jsonb_array_elements(batch) item on item->>'employer'=r.employer
    and item->>'website'=c.website and item->>'revision'=r.revision
  where r.draft->'pilot'='false' and r.draft->'fresh'='true'
    and not exists (select 1 from hydra_intel.edition_v30 p
      where p.company_id=r.company_id or p.employer=r.employer)
    and r.draft->'openings'=item->'openings' and r.draft->'departments'=item->'departments'
    and r.draft->'hiring_at'=item->'hiring_at' and item->'hiring_at'=item#>'{edition,as_of}'
    and hydra_intel.chart_matches_v30(item#>'{edition,chart}',r.draft->'revenue_series')
    and (jsonb_array_length(item#>'{edition,hypotheses}')=0 or (
      exists (select 1 from jsonb_array_elements(item#>'{edition,facts}') f
        where (f->>'date')::date >= (now() at time zone 'UTC')::date-180)
      and not exists (select 1 from jsonb_array_elements(r.draft->'updates') u
        where u->>'kind' in ('legal','workforce'))))
    and not exists (
      select 1 from jsonb_array_elements(item#>'{edition,facts}') f
      where (f->>'date')::date>(item->>'hiring_at')::date or not exists (
        select 1 from (
          select u->>'url' url,u->>'date' published,u->>'fact' fact
          from jsonb_array_elements(r.draft->'updates') u where u->>'employer'=r.employer
          union all
          select e#>>'{links,0,url}',e->>'date',e->>'text'
          from jsonb_array_elements(r.draft->'timeline') e where e->>'type'='event'
        ) s where s.url=f->>'url' and s.published=f->>'date'
          and f->>'fact'=case r.employer
            when 'Tevora' then replace(s.fact,'an Atlas feature mapping','a feature mapping')
            when 'TransGrid Energy' then replace(s.fact,'the Atlas VIII battery storage project','a battery storage project')
            else s.fact end
      )
    );
  get diagnostics released = row_count;
  if released<>86 then raise exception 'Release failed. % of 86 matched the approved evidence and listing snapshot', released; end if;
end
$release$;
