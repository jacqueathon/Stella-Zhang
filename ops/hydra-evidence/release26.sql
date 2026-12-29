-- Operator only. Replace the placeholder with the exact checked_at from the
-- approved V2.5 review batch. Never substitute now() or the latest timestamp.
-- First release only. Run inside a transaction and check the counts before commit.
do $release$
declare
  approved_at constant timestamptz := 'APPROVED_CHECKED_AT';
  released integer;
begin
  insert into hydra_intel.pilot_release_v26
    (company_id,employer,revision,urls,context,question,checked_at)
  select r.company_id,r.employer,r.revision,r.urls,r.context,r.question,r.checked_at
  from hydra_intel.pilot_review_v25 r
  join hydra_intel.briefs_v25 b using(company_id,employer)
  where r.checked_at=approved_at and b.draft#>'{pilot_review,current}'='true'
    and r.employer in ('Action Property Management','Anduril Industries','DoorDash',
      'Figma','Hadrian','Reddit','Rocket Lab','Scale AI','SpaceX','True Anomaly');
  get diagnostics released = row_count;
  if released <> 10 then
    raise exception 'Expected all ten employers from the approved review';
  end if;
end
$release$;
