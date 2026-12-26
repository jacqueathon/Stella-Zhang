-- Read-only review queue. Shows counts only. Hold even screened proposals until approval.
with plan as (
 select r.q,r.id,r.category,r.priority,case
 when w.state is distinct from 'candidate' or r.input_hash is distinct from encode(sha256(convert_to(w.candidate::text,'UTF8')),'hex') then 'changed input'
 when r.grouped_with is not null then 'review duplicate grouping'
 when r.source_hash is null then 'restore missing source'
 when 'non_draft_origin'=any(r.flags) then 'resolve non-draft origin'
 when s.method='publisher_lead' and s.proposal->>'verification'='indexed' then 'check original page and date'
 when s.method='publisher_lead' then 'check source permission and relevance'
 when r.category='headline' and 'identity_review'=any(r.flags) then 'verify employer'
 when r.category='headline' then 'find publisher'
 when s.proposal->>'summary' ~* 'background check|drug screening' then 'review screening conditions'
 when s.method is not null then 'review proposed job excerpts'
 when 'held_field'=any(r.flags) then 'resolve pending fields'
 when 'eligibility_review'=any(r.flags) then 'review eligibility wording'
 else 'review source manually' end next_step
 from z83_repairs.held r left join atlas83.work w using(q,id)
 left join z83_repairs.suggestions s using(q,id)
)
select category,next_step,count(*) n,count(*) filter(where priority<=1) high_risk from plan group by 1,2 order by 1,2;
