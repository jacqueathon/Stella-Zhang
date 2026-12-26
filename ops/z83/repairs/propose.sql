with t as (select 7 q,id,revision,state,changed from atlas_v7.tasks union all select 8,id,revision,state,changed from atlas_v8.tasks),
srcs as materialized (
 select w.q,w.id,w.candidate,t.revision,v.description src,public.explore_job_detail(v.job_id) detail
 from z83_repairs.held r join atlas83.work w using(q,id) join t using(q,id)
 join career_feed.job_versions v using(revision)
 join career_feed.listings l on l.id=v.job_id and l.title=v.title
 where r.category='job' and w.state='candidate' and w.original='draft'
 and w.stamp=t.changed and t.state='draft'
 and r.input_hash=encode(sha256(convert_to(w.candidate::text,'UTF8')),'hex')
 and r.source_hash=encode(sha256(convert_to(v.description,'UTF8')),'hex')
 and not exists(select 1 from career_feed.job_versions n where n.job_id=v.job_id and n.revision>v.revision)
), lines as (
 select s.*,e->>'field' field,e->>'quote' val,ord
 from srcs s cross join lateral jsonb_array_elements(candidate->'evidence') with ordinality as ev(e,ord)
 where detail->>'description'=src
), field_flags as (
 select q,id,field,bool_or(field is null or field<>all(array['qualification','pay','duty','skill','sponsorship','headline'])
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
 from lines group by q,id,field
), intact as (
 select q,id,field,val,ord from lines join field_flags using(q,id,field)
 where field in ('duty','qualification','skill','pay')
 and not (unsupported or fragment or boilerplate or eligibility or mismatch or conflict or hygiene or sensitive)
), kept as (
 select q,id,'intact_fields' method,jsonb_build_object('summary',string_agg(val,' | ' order by ord),
 'evidence',jsonb_agg(jsonb_build_object('field',field,'quote',val) order by ord)) proposal
 from intact group by 1,2
), blocks as (
 select s.*,btrim(line) val,ord, 
 case when btrim(line)~* '^(basic|required|minimum) qualifications:?$' then 'qualification'
 when btrim(line)~* '^(key |primary )?responsibilities:?$' then 'duty'
 when btrim(line)~'^.{1,75}:$' or (length(btrim(line)) between 4 and 75 and upper(line)=line and line~'[A-Z]') then 'end' end header
 from srcs s cross join lateral regexp_split_to_table(s.src,E'[\\r\\n]+') with ordinality b(line,ord)
 where s.detail->>'description'=s.src and not exists(select 1 from kept k where k.q=s.q and k.id=s.id)
), grouped as (
 select *,count(header) over(partition by q,id order by ord) grp from blocks
), items as (
 select *,max(header) over(partition by q,id,grp) field from grouped
), sets as (
 select q,id,field,grp,bool_or(field is null or field<>all(array['qualification','pay','duty','skill','sponsorship','headline'])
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
        (field='sponsorship' and val !~* 'sponsor')) sensitive,
 count(*) n, count(distinct val) unique_n, string_agg(val,' | ' order by ord) summary,
 jsonb_agg(jsonb_build_object('field',field,'quote',val) order by ord) evidence
 from items where header is null and val<>'' and field in ('qualification','duty')
 group by q,id,field,grp
), recovered as (
 select distinct on(q,id) q,id,'source_lines' method,jsonb_build_object('summary',summary,'evidence',evidence) proposal
 from sets where n between 1 and 8 and n=unique_n and length(summary)<=650
 and not (unsupported or fragment or boilerplate or eligibility or mismatch or conflict or hygiene or sensitive)
 and summary !~* 'preferred qualifications|benefits|compensation|[$£€]|salary|work permit|security checks'
 order by q,id,grp
)
insert into z83_repairs.suggestions(q,id,method,proposal)
select * from kept union all select * from recovered
