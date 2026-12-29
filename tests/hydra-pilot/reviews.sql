-- The unselected third update, private notes and extra draft fields must never leave the database.
insert into hydra_intel.evidence_v24 (company_id, employer, website, published, kind, source_type, url, fact)
select id, employer, website, current_date - k, 'product', 'Company announcement',
  'https://' || website || '/release/' || k,
  case k when 1 then 'The company released a new product.' when 2 then 'The company revised its schedule.'
    else 'PRIVATE_UNSELECTED_UPDATE' end
from roster cross join generate_series(1,3) k;
insert into hydra_intel.pilot_review_v25 (company_id, employer, revision, urls, context, question, review)
select b.company_id, b.employer, b.revision,
  case when r.n = 10 then array['https://' || website || '/release/1']
    else array['https://' || website || '/release/2', 'https://' || website || '/release/1'] end,
  'A product announcement does not confirm recruitment.',
  'Which line would I work on?', 'PRIVATE_REVIEW'
from hydra_intel.review_input_v25 b join roster r on b.company_id = r.id
where n <= 10;
