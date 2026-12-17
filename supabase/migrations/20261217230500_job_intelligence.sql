-- Requires career_feed.listings. Keep all versions off the public API.
create table career_feed.job_versions (
  revision bigint generated always as identity primary key,
  job_id uuid not null,
  captured_at timestamptz not null default clock_timestamp(),
  source_seen_at timestamptz,
  title text not null, location text, raw_description text not null,
  description text not null, facts jsonb not null,
  model text, analysis jsonb, analysed_at timestamptz,
  lease uuid, retry_after timestamptz, attempts integer not null default 0
);
create index on career_feed.job_versions(job_id,revision desc);
alter table career_feed.job_versions enable row level security;
revoke all on career_feed.job_versions from public,anon,authenticated;

create function career_feed.plain_job(s text) returns text
language plpgsql immutable strict set search_path='' as $$
declare code text;
begin
  s := replace(replace(s,'&amp;','&'),'&amp;','&');
  s := replace(replace(replace(replace(s,'&lt;','<'),'&gt;','>'),'&quot;','"'),'&nbsp;',' ');
  s := regexp_replace(s,'<(script|style)\M[^>]*>.*?</\1>','','gi');
  s := regexp_replace(s,'</?(br|p|div|li|h[1-6]|tr|ul|ol|section)\M[^>]*>',E'\n','gi');
  s := regexp_replace(s,'</?[a-zA-Z][^<>]*>','','g');
  s := replace(replace(replace(replace(s,'&ndash;','–'),'&mdash;','—'),'&rsquo;','’'),'&bull;','•');
  for code in select distinct m[1] from regexp_matches(s,'&#([0-9]{1,7});','g') m limit 100 loop
    if code::int between 32 and 1114111 and code::int not between 55296 and 57343 then
      s := replace(s,'&#'||code||';',chr(code::int));
    end if;
  end loop;
  return btrim(regexp_replace(regexp_replace(s,'[ \t ]+',' ','g'),E' *[\r\n][[:space:]]*',E'\n','g'),E' \n');
end $$;

-- Extract exact mentions, never infer eligibility or a salary period.
create function career_feed.job_facts(s text) returns jsonb
language sql immutable set search_path='' as $$
  with lines as materialized (
    select btrim(t) t,n from regexp_split_to_table(s,E'\n') with ordinality l(t,n)
  ), terms as (
    select distinct lower(m[1]) skill from regexp_matches(s,
      '\m(SQL|Python|Power BI|Tableau|Excel|Snowflake|AWS|Azure|JavaScript|Java|Looker|Salesforce|Alteryx|SAS|BigQuery|MATLAB|Google Analytics|Spark|Git|Kubernetes|Docker|React|TypeScript|Linux|Oracle|SAP|Jira|Rust|GoLang|Scala|Pandas|TensorFlow|PyTorch|Databricks)\M','gi') m where m[1] <> 'excel'
  )
  select jsonb_build_object(
    'skills',coalesce((select jsonb_agg(skill order by skill) from terms),'[]'),
    'pay',(select string_agg(t,E'\n' order by n) from
      (select * from lines where t ~* '(\$|USD\s*)\s*[0-9]' order by n limit 3) x),
    'sponsorship',(select string_agg(t,E'\n' order by n) from
      (select * from lines where t ~* '(visa sponsor|sponsor(ship|ing|ed)? (for |of )?(employment|work|a visa|visas|applicants)|immigration sponsor|require sponsorship|provide sponsorship|without sponsorship|no sponsorship|work authori[zs]|visa\M|h-?1b\M|employment authorization)' order by n limit 3) x),
    'qualifications',(select string_agg(t,E'\n' order by n) from
      (select * from lines where t ~* '(bachelor|master.?s degree|ph\.?d\M|[0-9]\+? years?|equivalent experience|associate.?s degree)' order by n limit 4) x)
  )
$$;

create function career_feed.capture_job(j public.jobs) returns void
language plpgsql security definer set search_path='' as $$
declare cleaned text;
begin
  if coalesce(j.description,'')='' then return; end if;
  cleaned := career_feed.plain_job(j.description);
  insert into career_feed.job_versions(job_id,source_seen_at,title,location,raw_description,description,facts)
  values(j.id,j.last_seen_at,j.title,j.location,j.description,cleaned,career_feed.job_facts(cleaned));
end $$;
revoke all on function career_feed.capture_job(public.jobs) from public,anon,authenticated;
create function career_feed.record_job() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op='INSERT' or (new.description,new.title,new.location) is distinct from
    (old.description,old.title,old.location) then
    perform career_feed.capture_job(new);
  end if;
  return new;
end $$;
revoke all on function career_feed.record_job() from public,anon,authenticated;
create trigger job_intelligence_versions after insert or update of description,title,location on public.jobs
for each row execute function career_feed.record_job();

create function public.explore_job_detail(listing_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('description',v.description,'facts',v.facts,'analysis',v.analysis,
    'model',v.model,'analysed_at',v.analysed_at)
  from career_feed.job_versions v join career_feed.listings l on l.id=v.job_id
  join public.jobs j on j.id=v.job_id and j.description=v.raw_description
  where v.job_id=listing_id order by v.revision desc limit 1
$$;
revoke all on function public.explore_job_detail(uuid) from public,anon;
grant execute on function public.explore_job_detail(uuid) to authenticated;

-- Lease a single current, active revision. No user profile leaves the browser.
create function public.claim_job_analysis() returns jsonb
language sql volatile security definer set search_path='' as $$
  with candidate as (
    select v.revision from career_feed.job_versions v join career_feed.listings l on l.id=v.job_id
    join public.jobs j on j.id=v.job_id and j.description=v.raw_description
    where v.analysis is null and v.attempts<4 and (v.retry_after is null or v.retry_after<now())
      and not exists(select 1 from career_feed.job_versions newer where newer.job_id=v.job_id and newer.revision>v.revision)
    order by v.revision desc limit 1 for update of v skip locked
  )
  update career_feed.job_versions v set lease=gen_random_uuid(),retry_after=now()+interval '15 minutes',attempts=attempts+1
  from candidate c where c.revision=v.revision
  returning jsonb_build_object('revision',v.revision,'ticket',v.lease,'title',v.title,'description',v.description)
$$;
create function public.finish_job_analysis(version_id bigint,ticket uuid,engine text,result jsonb) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  if jsonb_typeof(result) is distinct from 'object' or octet_length(result::text)>24000 then
    raise exception 'Invalid result';
  end if;
  update career_feed.job_versions set analysis=result,model=engine,analysed_at=now(),lease=null,retry_after=null
    where revision=version_id and lease=ticket and analysis is null and retry_after>now();
  return found;
end $$;
revoke all on function public.claim_job_analysis(),public.finish_job_analysis(bigint,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.claim_job_analysis(),public.finish_job_analysis(bigint,uuid,text,jsonb) to service_role;
notify pgrst,'reload schema';


