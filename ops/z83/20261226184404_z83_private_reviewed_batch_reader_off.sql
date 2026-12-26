-- Additive only. No data copy, scheduled jobs, triggers or changes to worker tables.
create schema z83_private;
revoke all on schema z83_private from public,anon,authenticated,service_role;

create table z83_private.batches(
 batch text primary key check(batch ~ '^[a-z0-9][a-z0-9_-]{2,63}$'),
 reviewer text not null check(length(btrim(reviewer)) between 1 and 120),
 expected integer not null check(expected between 1 and 100000),
 staged_at timestamptz not null default now()
);
create table z83_private.items(
 batch text references z83_private.batches,
 q integer not null check(q in (7,8)), id bigint not null,
 fingerprint text not null check(fingerprint ~ '^[0-9a-f]{64}$'),
 surface text not null check(surface in ('job','headline')),
 entity text not null, url_key text, title_key text,
 primary key(batch,q,id),
 check((surface='job' and url_key is null and title_key is null) or
       (surface='headline' and url_key is not null and title_key is not null))
);
create unique index one_job on z83_private.items(batch,entity) where surface='job';
create unique index one_source on z83_private.items(batch,entity,url_key) where surface='headline';
create unique index one_title on z83_private.items(batch,entity,title_key) where surface='headline';
create index batch_reads on z83_private.items(batch,surface,entity);
-- Zero rows means OFF. No default batch or automatic activation.
create table z83_private.live (
 singleton boolean primary key default true check(singleton),
 batch text not null references z83_private.batches,
 activated_at timestamptz not null default now()
);
alter table z83_private.batches enable row level security;
alter table z83_private.items enable row level security;
alter table z83_private.live enable row level security;
revoke all on all tables in schema z83_private from public,anon,authenticated,service_role;

-- Reconstruct only from current sources. A recovery row always takes precedence,
-- including when held. Original drafts outside recovery need independent approval.
create function z83_private.inspect_one(p_q integer,p_id bigint)
returns table(surface text,entity text,fingerprint text,payload jsonb)
language sql stable set search_path='' as $inspect$
with tasks as not materialized (
  select 7 q,id,revision,company_id,version_id,state,changed,result from atlas_v7.tasks
  union all select 8,id,revision,company_id,version_id,state,changed,result from atlas_v8.tasks
), selected as (
  select t.q,t.id,w.priority,
    case when w.id is null then t.result else w.candidate end candidate,
    coalesce(w.original,t.state) original,coalesce(w.stamp,t.changed) stamp
  from tasks t left join atlas83.work w using(q,id)
  where t.q=p_q and t.id=p_id and t.state='draft'
    and (w.id is null or (w.state='candidate' and w.original='draft'))
), base as materialized (
  select w.q,w.id,w.priority,w.candidate,w.original,w.stamp,t.revision,v.job_id,
    j.company_id job_company,l.employer,l.title job_title,l.url job_url,t.version_id,t.company_id,h.canonical_url,h.published_at,h.discovered_at,c.name,h.title,
    i.src->>'text' src,i.src->>'kind' kind,
    i.changed is distinct from w.stamp or i.state is distinct from w.original or i.src is null as drift,
    l.title is distinct from v.title as changed_title,
    case when t.revision is not null then public.explore_job_detail(v.job_id) end detail
  from selected w join tasks t using(q,id)
  left join atlas83.inputs i using(q,id)
  left join career_feed.job_versions v on v.revision=t.revision
  left join public.jobs j on j.id=v.job_id
  left join career_feed.listings l on l.id=v.job_id
  left join atlas_intel.pending_headlines h on h.company_id=t.company_id and h.version_id=t.version_id
  left join public.companies c on c.id=t.company_id
  where true
), checks as (
  select b.*, case when revision is null then 'headline' else 'job' end category, a.*,
    row_number() over(partition by job_id order by q,id) job_rank,
    row_number() over(partition by company_id,lower(trim(title)) order by discovered_at desc,q,id) title_rank,
    row_number() over(partition by company_id,split_part(canonical_url,'#',1) order by discovered_at desc,q,id) url_rank
  from base b cross join lateral (
    select count(*) pieces,
      jsonb_agg(jsonb_build_object('field',field,'quote',val) order by ord) approved_quotes,
      count(*)<>count(distinct (field,val)) repeated,
      bool_or(field is null or field<>all(array['qualification','pay','duty','skill','sponsorship','headline'])
        or (revision is null)<>(field='headline')) unsupported,
      bool_or(field<>'headline' and (val ~* '(:|…|[.]{3}|[,;]|[[:space:]](U[.]S[.]|e[.]g[.]|i[.]e[.]|and|or|the|to|in|with|a|for|of|including))\s*$|^((required|basic|preferred|minimum|key|desired|essential|additional|job|other|core|your|technical) )*(qualifications|responsibilities|skills( and experience)?|requirements|duties|experience|about the role|what you.ll do|what you will do|what you.ll need|what we.re looking for)[. ]*$'
        or (field in ('skill','qualification','duty') and length(trim(val))<25))) fragment,
      bool_or(field<>'headline' and val ~* 'equal opportunity|discriminat|protected veteran|reasonable accommodation|privacy policy|applicants with disabilities|affirmative action|e-verify|all qualified applicants') boilerplate,
      bool_or(field<>'headline' and val ~* '\mITAR\M|export control|export regulations|citizen|permanent resident|clearance|U[.]S[.] person|sponsor|\mvisa\M|authori[sz]ed to work|work authori[sz]ation') eligibility,
      bool_or(val is null or invalid_type or length(trim(val)) not between 12 and 400 or strpos(src,val)=0) mismatch,
      bool_or(coalesce(detail->'review_fields','[]') ? case field when 'skill' then 'skills'
        when 'duty' then 'responsibilities' when 'qualification' then 'qualifications' else field end) conflict,
      bool_or(val ~* '\m(tbd|todo|placeholder|lorem ipsum|undefined|null)\M|xx+%|https?://|[[:alnum:]._-]+@[[:alnum:]._-]+[.][a-z]{2,}|<[^>]+>|[[:cntrl:]]') hygiene,
      bool_or((field='pay' and (val !~* '[$£€][ ]*[0-9]|USD[ ]*[0-9]' or val !~* 'salary|compensation|pay|hour|annua|wage|per year|/yr|/hr|base range')) or
        (field='sponsorship' and val !~* 'sponsor')) sensitive,
      string_agg(val,' | ' order by ord) assembled
    from (select e->>'field' field,e->>'quote' val,ord,jsonb_typeof(e->'quote') is distinct from 'string' invalid_type
      from jsonb_array_elements(case when jsonb_typeof(candidate->'evidence')='array' then candidate->'evidence' else '[]' end)
        with ordinality as ev(e,ord)) snippets
  ) a
), flagged as (
  select *,array_remove(array[
    case when drift or src is null or kind is distinct from category then 'source_changed_or_missing' end,
    case when category='job' and (changed_title or detail->>'description' is distinct from src or job_id is null or job_company is null or employer is null) then 'listing_mismatch' end,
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
    case when category='headline' and (canonical_url is null or canonical_url !~ '^https://[A-Za-z0-9.-]+/[^ ]*$' or canonical_url ~ '[[:space:]]' or length(canonical_url)>2048 or length(title)>400 or length(name)>200 or
      lower(split_part(canonical_url,'/',3))='news.google.com') then 'publisher_review' end,
    case when category='headline' and (discovered_at is null or discovered_at>now() or published_at>now()) then 'dates' end
  ],null) flags from checks
)
, output as (
 select category surface,coalesce(job_id::text,name) entity,
   case when category='job' then jsonb_build_object('status','approved',
       'description_sha256',encode(sha256(convert_to(src,'UTF8')),'hex'),'evidence',approved_quotes)
     else jsonb_build_object('status','approved','employer',name,'title',title,
       'observed',(discovered_at at time zone 'UTC')::date,
       'published',(published_at at time zone 'UTC')::date,'url',canonical_url) end payload,
   jsonb_build_array(q,id,extract(epoch from stamp),revision,job_company,employer,job_title,job_url,
     company_id,version_id,priority) provenance
 from flagged
 where flags='{}' and (category='job' or exists(
   select 1 from atlas_intel.document_versions dv
   join atlas_intel.documents doc on doc.id=dv.document_id
   join atlas_intel.sources s on s.id=doc.source_id and s.enabled
   where dv.id=flagged.version_id and not exists(
     select 1 from atlas_intel.document_versions newer where newer.document_id=dv.document_id
     and newer.id<>dv.id and newer.observed_at>=dv.observed_at)))
)
select surface,entity,encode(sha256(convert_to(jsonb_build_array(provenance,payload)::text,'UTF8')),'hex') fingerprint,payload
from output
$inspect$;

-- Supply only explicitly reviewed, complete selections from inspect_one.
-- Rebuilding from references avoids storing a second copy of job text.
create function z83_private.stage(p_batch text,p_reviewer text,p_manifest jsonb)
returns integer language plpgsql set search_path='' as $stage$
declare n integer:=jsonb_array_length(p_manifest); staged integer;
begin
 if n is null or n<1 then raise exception 'Empty manifest'; end if;
 insert into z83_private.batches(batch,reviewer,expected) values(p_batch,p_reviewer,n);
 insert into z83_private.items(batch,q,id,fingerprint,surface,entity,url_key,title_key)
 select p_batch,m.q,m.id,r.fingerprint,r.surface,r.entity,
   encode(sha256(convert_to(split_part(r.payload->>'url','#',1),'UTF8')),'hex'),
   encode(sha256(convert_to(lower(btrim(r.payload->>'title')),'UTF8')),'hex')
 from jsonb_to_recordset(p_manifest) m(q integer,id bigint,fingerprint text,approved boolean)
 cross join lateral z83_private.inspect_one(m.q,m.id) r
 where m.approved is true and m.fingerprint=r.fingerprint;
 get diagnostics staged=row_count;
 if staged<>n then raise exception 'Unapproved, changed or ineligible selection'; end if;
 if exists(select 1 from z83_private.items where batch=p_batch and surface='headline'
   group by entity having count(*)>20) then raise exception 'Select at most 20 headlines per company'; end if;
 return staged;
end $stage$;

-- Only the owner can switch a complete, explicitly staged batch. NULL disables.
create function z83_private.switch_batch(p_batch text)
returns void language plpgsql set search_path='' as $switch$
begin
 lock table z83_private.live in share row exclusive mode;
 if p_batch is null then delete from z83_private.live; return; end if;
 if exists(select 1 from atlas83.work where state='pending') then raise exception 'Recovery incomplete'; end if;
 if not exists(select 1 from z83_private.batches b where b.batch=p_batch and b.expected=(
  select count(*) from z83_private.items i cross join lateral z83_private.inspect_one(i.q,i.id) r
  where i.batch=b.batch and r.fingerprint=i.fingerprint and i.entity=r.entity and i.surface=r.surface))
 then raise exception 'Unknown, incomplete or stale batch'; end if;
 insert into z83_private.live(batch) values(p_batch)
 on conflict(singleton) do update set batch=excluded.batch,activated_at=now();
end $switch$;
revoke all on all functions in schema z83_private from public,anon,authenticated,service_role;

create function public.atlas_published_v1(p_batch text,p_kind text,p_key text)
returns jsonb language plpgsql stable security definer set search_path='' as $read$
declare records jsonb;
begin
 if auth.uid() is null or coalesce(auth.jwt()->>'is_anonymous','false')<>'false'
    or p_kind is null or p_kind not in ('job','company') or p_key is null or length(p_key) not between 1 and 200
    or not exists(select 1 from z83_private.live where batch=p_batch)
 then return null; end if;
 select jsonb_agg(r.payload order by r.payload->>'observed' desc,i.q,i.id) into records
 from z83_private.items i cross join lateral z83_private.inspect_one(i.q,i.id) r
 where i.batch=p_batch and i.entity=p_key and i.surface=case when p_kind='job' then 'job' else 'headline' end
 and r.fingerprint=i.fingerprint and r.entity=i.entity and r.surface=i.surface;
 if records is null or jsonb_array_length(records)>(case when p_kind='job' then 1 else 20 end)
 then return null; end if;
 return jsonb_build_object('batch',p_batch,'kind',p_kind,'key',p_key,'status','published','rows',records);
end $read$;
revoke all on function public.atlas_published_v1(text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.atlas_published_v1(text,text,text) to authenticated;
