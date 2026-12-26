-- Read-only review of the recovery snapshot. No text, keys or personal data returned.
with tasks as (
  select 7 q,id,revision,company_id,version_id from atlas_v7.tasks
  union all select 8,id,revision,company_id,version_id from atlas_v8.tasks
), base as materialized (
  select w.q,w.id,w.priority,w.candidate,w.original,t.revision,v.job_id,
    t.company_id,h.canonical_url,h.published_at,h.discovered_at,c.name,h.title,
    i.src->>'text' src,i.src->>'kind' kind,
    i.changed is distinct from w.stamp or i.state is distinct from w.original or i.src is null as drift,
    l.title is distinct from v.title as changed_title,
    case when t.revision is not null then public.explore_job_detail(v.job_id) end detail
  from atlas83.work w left join tasks t using(q,id)
  left join atlas83.inputs i using(q,id)
  left join career_feed.job_versions v on v.revision=t.revision
  left join career_feed.listings l on l.id=v.job_id
  left join atlas_intel.pending_headlines h on h.company_id=t.company_id and h.version_id=t.version_id
  left join public.companies c on c.id=t.company_id
  where w.state='candidate'
), checks as (
  select b.*, case when revision is null then 'headline' else 'job' end category, a.*,
    row_number() over(partition by job_id order by q,id) job_rank,
    row_number() over(partition by company_id,lower(trim(title)) order by discovered_at desc,q,id) title_rank,
    row_number() over(partition by company_id,split_part(canonical_url,'#',1) order by discovered_at desc,q,id) url_rank
  from base b cross join lateral (
    select count(*) pieces,
      count(*)<>count(distinct (field,val)) repeated,
      bool_or(field is null or field<>all(array['qualification','pay','duty','skill','sponsorship','headline'])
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
      string_agg(val,' | ' order by ord) assembled
    from (select e->>'field' field,e->>'quote' val,ord
      from jsonb_array_elements(case when jsonb_typeof(candidate->'evidence')='array' then candidate->'evidence' else '[]' end)
        with ordinality as ev(e,ord)) snippets
  ) a
), flagged as (
  select *,array_remove(array[
    case when drift or src is null or kind is distinct from category then 'source_changed_or_missing' end,
    case when category='job' and (changed_title or detail->>'description' is distinct from src or job_id is null) then 'listing_mismatch' end,
    case when original<>'draft' then 'non_draft_origin' end,
    case when pieces not between 1 and 8 or assembled is distinct from candidate->>'summary' or length(assembled)>650 then 'structure' end,
    case when mismatch or (category='headline' and assembled is distinct from title) then 'quotation' end,
    case when unsupported then 'unsupported_field' end,
    case when conflict then 'held_field' end,
    case when fragment then 'fragment_or_heading' end,
    case when boilerplate then 'boilerplate' end,
    case when eligibility then 'eligibility_review' end,
    case when sensitive then 'sensitive_context' end,
    case when repeated then 'repeated_excerpt' end,
    case when hygiene then 'text_review' end,
    case when category='job' and job_rank>1 then 'duplicate_job' end,
    case when category='headline' and (title_rank>1 or url_rank>1) then 'repeat_headline' end,
    case when category='headline' and (name is null or strpos(lower(title),lower(name))=0) then 'identity_review' end,
    case when category='headline' and (canonical_url is null or canonical_url !~ '^https://[^/@[:space:]]+/' or
      lower(split_part(canonical_url,'/',3))='news.google.com') then 'publisher_review' end,
    case when category='headline' and (discovered_at is null or discovered_at>now() or published_at>now()) then 'dates' end
  ],null) flags from checks
)
, numbered as (
 select *,first_value(q||':'||id) over(partition by company_id,lower(trim(title)) order by (src is not null) desc,(original='draft') desc,discovered_at desc,q,id) leader
 from flagged
), scope as (
 select count(*)=1414 and md5(string_agg(q||':'||id||':'||md5(candidate::text),',' order by q,id))='66233e56c9a8e81a8058281564a0a40f'
 and count(*) filter(where flags<>'{}')=908 and count(*) filter(where category='job' and flags<>'{}')=631 ok
 from flagged
)
insert into z83_repairs.held(q,id,category,priority,flags,input_hash,source_hash,grouped_with)
select q,id,category,priority,flags,encode(sha256(convert_to(candidate::text,'UTF8')),'hex'),
 encode(sha256(convert_to(src,'UTF8')),'hex'),
 case when category='headline' and leader<>(q||':'||id) then leader end
 from numbered where flags<>'{}' and (select ok from scope)
