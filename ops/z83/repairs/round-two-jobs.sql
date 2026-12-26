-- Manual, private proposals only. Do not use for publication.
-- Keep one complete action line and/or one experience line under recognised headers.
-- An excerpt can pass structural checks while omitting important qualifications.
with t as (select 7 q,id,revision,state,changed from atlas_v7.tasks union all select 8,id,revision,state,changed from atlas_v8.tasks),
srcs as materialized (
 select w.q,w.id,w.candidate,t.revision,v.description src,public.explore_job_detail(v.job_id) detail
 from z83_repairs.held r join atlas83.work w using(q,id) join t using(q,id)
 join career_feed.job_versions v using(revision)
 join career_feed.listings l on l.id=v.job_id and l.title=v.title
 where not exists(select from z83_repairs.suggestions z where z.q=w.q and z.id=w.id) and r.category='job' and w.state='candidate' and w.original='draft'
 and w.stamp=t.changed and t.state='draft'
 and r.input_hash=encode(sha256(convert_to(w.candidate::text,'UTF8')),'hex')
 and r.source_hash=encode(sha256(convert_to(v.description,'UTF8')),'hex')
 and not exists(select 1 from career_feed.job_versions n where n.job_id=v.job_id and n.revision>v.revision)
), raw as (
select q,id,trim(x) val,ord from srcs s cross join lateral regexp_split_to_table(src,E'[\\r\\n]+') with ordinality a(x,ord) where detail->>'description'=src
), labels as (
select *,case when val ~* '^(key |job |primary )?responsibilities:?$|^what you(.ll| will) do:?$|^essential duties( and responsibilities)?:?$' then 'duty'
when val ~* '^(basic|required|minimum) qualifications:?$|^you.ll bring these qualifications:?$' then 'qualification'
when val ~ ':$' or length(val)<32 then 'stop' end header from raw
), tagged as (
select *,max(ord) filter(where header is not null) over(partition by q,id order by ord) grp from labels
), items as (
select q,id,ord,val,first_value(header) over(partition by q,id,grp order by ord) field,ord-grp span from tagged
), screened as (
select q,id,field,val,ord,bool_or(field is null or field<>all(array['qualification','pay','duty','skill','sponsorship','headline'])
        or (revision is null)<>(field='headline')) unsupported,
      bool_or(field<>'headline' and (val ~* '(:|…|[.]{3}|[,;]|[[:space:]](U[.]S[.]|e[.]g[.]|i[.]e[.]|and|or|the|to|in|with|a|for|of|including))\s*$|^((required|basic|preferred|minimum|key|desired|essential|additional|job|other|core|your|technical) )*(qualifications|responsibilities|skills( and experience)?|requirements|duties|experience|about the role|what you.ll do|what you will do|what you.ll need|what we.re looking for)[. ]*$'
        or (field in ('skill','qualification','duty') and length(trim(val))<25))) fragment,
      bool_or(field<>'headline' and val ~* 'equal opportunity|discriminat|protected veteran|reasonable accommodation|privacy policy|applicants with disabilities|affirmative action|e-verify|all qualified applicants') boilerplate,
      bool_or(field<>'headline' and val ~* '\mITAR\M|export control|export regulations|citizen|permanent resident|clearance|U[.]S[.] person|sponsor|\mvisa\M|authori[sz]ed to work|work authori[sz]ation') eligibility,
      bool_or(val is null or length(trim(val)) not between 12 and 400 or strpos(src,val)=0) mismatch,
      bool_or(coalesce(detail->'review_fields','[]') ? case field when 'skill' then 'skills'
        when 'duty' then 'responsibilities' when 'qualification' then 'qualifications' else field end) conflict,
      bool_or(val ~* '\m(tbd|todo|placeholder|lorem ipsum|undefined|null)\M|xx+%|https?://|[[:alnum:]._-]+@[[:alnum:]._-]+[.][a-z]{2,}|<[^>]+>|[[:cntrl:]]') hygiene,
      bool_or((field='pay' and (val !~* '[$£€][ ]*[0-9]|USD[ ]*[0-9]' or val !~* 'salary|compensation|pay|hour|annua|wage|per year|/yr|/hr|base range')) or
        (field='sponsorship' and val !~* 'sponsor')) sensitive
from items join srcs using(q,id) where span between 1 and 8 and field in ('qualification','duty')
and length(val) between 40 and 310 and val !~* 'preferred|benefits|compensation|[$£€]|salary|work permit|security checks|background check|drug screen|other duties|nice to have|plus\M$|[;:]|^\s*(or|and|either)\M'
group by q,id,field,val,ord
), clean as (
select * from screened where not (unsupported or fragment or boilerplate or eligibility or mismatch or conflict or hygiene or sensitive)
), ranked as (
select *,row_number() over(partition by q,id,field order by ord) rn from clean
where val !~* '\m(suitable|applicants?|screening|test positive|felony|criminal|citizenship|authorized|authorisation|export|nationality|relocation|travel|disability|authorized|lawful|instead|alternatively)\M'
and ((field='duty' and val ~ '^[• -]*(Act|Advise|Apply|Assemble|Assess|Assist|Build|Capture|Collaborate|Communicate|Complete|Conduct|Contribute|Coordinate|Create|Define|Deliver|Derive|Design|Develop|Diagnose|Document|Drive|Educate|Enable|Ensure|Establish|Evaluate|Execute|Fabricate|Facilitate|Forecast|Grow|Identify|Implement|Improve|Inspect|Integrate|Lead|Maintain|Manage|Monitor|Operate|Oversee|Own|Partner|Perform|Plan|Prepare|Produce|Provide|Report|Research|Review|Serve|Support|Test|Track|Train|Use|Work|Write)\M')
or (field='qualification' and val ~* '^[• -]*(Experience (with|in)|Familiarity with|Knowledge of|Proficien(cy in|t in)|Strong (knowledge|understanding) of|Demonstrated experience)\M'))
), proposed as (
select q,id,'source_lines' method,jsonb_build_object('pass','second','scope','Partial excerpts for human review only',
'summary',string_agg(val,' | ' order by ord),'evidence',jsonb_agg(jsonb_build_object('field',field,'quote',val) order by ord)) proposal
from ranked where rn=1 group by q,id having count(*)=count(distinct val)
)
insert into z83_repairs.suggestions(q,id,method,proposal)
select * from proposed on conflict(q,id) do nothing;
