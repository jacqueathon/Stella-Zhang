-- One-time release by the operator, inside a transaction. Supply the approved
-- review timestamp and exact private JSON array. Do not commit a filled template.
do $release$
declare
  approved_at constant timestamptz := 'APPROVED_CHECKED_AT';
  batch constant jsonb := $edition$APPROVED_JSON$edition$::jsonb;
  released integer;
begin
  if jsonb_array_length(batch)<>10 then raise exception 'Expected ten approved employers'; end if;
  insert into hydra_intel.edition_v30
    (company_id,employer,revision,urls,context,question,checked_at,edition)
  select r.company_id,r.employer,r.revision,r.urls,r.context,r.question,r.checked_at,
    item-array['openings','departments']
  from hydra_intel.pilot_review_v25 r
  join hydra_intel.briefs_v25 b using(company_id,employer)
  join jsonb_array_elements(batch) item on item->>'employer'=r.employer
  where r.checked_at=approved_at and b.draft#>'{pilot_review,current}'='true'
    and b.draft->'pilot'='true' and b.draft->'fresh'='true'
    and b.draft->'openings'=item->'openings' and b.draft->'departments'=item->'departments'
    and (b.draft->>'hiring_at')::timestamptz=(item->>'as_of')::timestamptz
    and r.urls <@ array(select fact->>'url' from jsonb_array_elements(item->'facts') fact);
  get diagnostics released = row_count;
  if released<>10 then raise exception 'Approval, sources or snapshot mismatch'; end if;
end
$release$;
