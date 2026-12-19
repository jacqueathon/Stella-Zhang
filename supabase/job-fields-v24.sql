-- Reversible projection over the live review ledger. Preserve original receipts and full publications.
set local lock_timeout='2s';
create table hs_worker23.field_results (
 revision bigint primary key,
 analysis jsonb not null,
 pending text[] not null,
 eligibility text[] not null,
 processed_at timestamptz not null default clock_timestamp()
);
alter table hs_worker23.field_results enable row level security;
revoke all on hs_worker23.field_results from public,anon,authenticated,service_role;

create function hs_worker23.validate_fields(d text,p jsonb,flags jsonb)
returns table(analysis jsonb,pending text[],eligibility text[])
language plpgsql immutable strict set search_path='' as $$
declare
 k text; a jsonb; q jsonb; s text; keep text[]; lines text[]:=string_to_array(d,E'\n');
 keys text[]:=array['skills','responsibilities','qualifications','pay','workMode','sponsorship'];
 sensitive text:='\m(ITAR|EAR|export[- ]control\w*|export regulations|visa\w*|sponsor\w*|immigration|H-?1B|citizen\w*|permanent resident|work authori\w*|authori[sz]ed to work|U[.]S[.] Person|OTE|salary|compensation|USD)\M|[$]';
begin
 if jsonb_typeof(p)<>'object' or jsonb_typeof(flags)<>'array' or octet_length(p::text)>22000
    or not (p ?& keys) or (p-keys)<>'{}'::jsonb then return; end if;
 if jsonb_array_length(flags)=0 or exists(
   select from jsonb_array_elements_text(flags) x where x is null or x not in
   ('Check compensation or eligibility context','Check sponsorship wording','Review missing skills',
   'Insufficient skills after recovery','Review missing responsibilities','Review missing qualifications',
   'Overlapping sections','Check non-base compensation','Multiple compensation excerpts',
   'Unresolved pay','Check work mode','Source mentions different shifts','Source seniority differs from title')
 ) then return; end if;
 analysis:='{}';pending:='{}';
 -- Only quote actual export requirements, never infer an immigration or sponsorship outcome.
 eligibility:=array(select distinct l from unnest(lines) l where length(l) between 25 and 450
    and l ~* '\m(ITAR|export control|export regulations)\M'
    and l ~* 'must be|required under|eligible to obtain|citizen|lawful permanent' order by l limit 3);
 foreach k in array keys loop
   a:=p->k; keep:='{}';
   if jsonb_typeof(a)<>'array' then return;end if;
   if jsonb_array_length(a)>5 then return;end if;
   for q in select value from jsonb_array_elements(a) loop
     s:=q#>>'{}';
     if jsonb_typeof(q)<>'string' or length(s) not between 2 and 450 or btrim(s)='' or strpos(d,s)=0
       or lower(s)=any(array(select lower(x) from unnest(keep) x)) then continue; end if;
     if k='skills' then
       if s ~* sensitive or length(s)>85 or s ~ '[[:cntrl:]]' or cardinality(regexp_split_to_array(s,'\s+'))>8 then continue; end if;
       if not exists(select from unnest(lines) l where strpos(l,s)>0 and l !~* 'to conform to|equal opportunity|visa sponsorship') then continue; end if;
     else
       if not (s=any(lines)) then continue;end if;
       if k in ('responsibilities','qualifications') then
         if length(s)<25 or s ~* sensitive or s ~* 'equal opportunity|privacy policy|benefits include|^about us'
           or (p->(case k when 'responsibilities' then 'qualifications' else 'responsibilities' end)) ? s
           or (flags ? 'Source mentions different shifts' and s ~* 'shift')
           or (flags ? 'Source seniority differs from title' and s ~* 'senior|lead') then continue; end if;
       elsif k='pay' then
         if jsonb_array_length(a)<>1 or flags ?| array['Unresolved pay','Multiple compensation excerpts','Check non-base compensation']
           or d ~* '\mOTE\M|on.target earnings'
           or s !~* '^(base salary|salary range|base pay|annual salary|base salary range|hourly rate)[ :]+[$][0-9][0-9,]*(\.[0-9]{1,2})?([ ]*(-|–|—|to)[ ]*[$][0-9][0-9,]*(\.[0-9]{1,2})?)?([ ]+(USD|per hour|per year|annually))?[.]?$'
           or (select count(*) from unnest(lines) l where l ~ '[$][0-9]|USD [0-9]')<>1
         then continue;end if;
       elsif k='workMode' then
         if flags ?| array['Check work mode','Source mentions different shifts'] or s ~* sensitive
           or s !~* 'on[- ]site|office-based' or d ~* '\m(hybrid|remote)\M' then continue; end if;
       else continue; -- sponsorship always needs separate approval on held jobs
       end if;
     end if;
     keep:=array_append(keep,s);
   end loop;
   if k='skills' and (cardinality(keep)<2 or flags ?| array['Review missing skills','Insufficient skills after recovery']) then keep:='{}';end if;
   if cardinality(keep)<jsonb_array_length(a)
      or (k in ('skills','responsibilities','qualifications') and cardinality(keep)=0)
      or (k='pay' and cardinality(keep)=0 and (d ~ '[$][0-9]|USD [0-9]' or flags ? 'Unresolved pay'))
      or (k='sponsorship' and d ~* '\m(visa\w*|immigration|H-?1B|sponsor\w*)\M')
      or (k='workMode' and flags ?| array['Check work mode','Source mentions different shifts'])
   then pending:=array_append(pending,k); end if;
   analysis:=analysis||jsonb_build_object(k,keep);
 end loop;
 if exists(select from jsonb_each(analysis) f where jsonb_array_length(f.value)>0) then return next;end if;
end $$;

create function hs_worker23.recover_fields(rev bigint) returns void
language sql set search_path='' as $$
 insert into hs_worker23.field_results(revision,analysis,pending,eligibility)
 select w.revision,x.analysis,x.pending,x.eligibility
 from hs_worker23.work w join career_feed.job_versions v using(revision)
 join public.jobs j on j.id=v.job_id and j.description=v.raw_description
 join career_feed.listings l on l.id=v.job_id
 cross join lateral hs_worker23.validate_fields(v.description,w.body->'result',w.body->'review') x
 where w.revision=rev and w.mode='live' and w.state='review' and w.body->>'decision'='review'
   and v.analysis is null and v.lease is null and v.retry_after='infinity'
   and not exists(select from career_feed.job_versions n where n.job_id=v.job_id and n.revision>rev)
 on conflict(revision) do nothing
$$;
create function hs_worker23.after_review() returns trigger
language plpgsql set search_path='' as $$
begin
 perform hs_worker23.recover_fields(new.revision);
 return new;
exception when others then
 raise warning 'Field recovery deferred on revision %, SQLSTATE %',new.revision,sqlstate;
 return new;
end $$;
revoke all on function hs_worker23.validate_fields(text,jsonb,jsonb), hs_worker23.recover_fields(bigint), hs_worker23.after_review() from public,anon,authenticated,service_role;
create trigger v24_live_review after update of state on hs_worker23.work
 for each row when (new.mode='live' and old.state='leased' and new.state='review')
 execute function hs_worker23.after_review();

create or replace function public.explore_job_detail(listing_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('description',v.description,
   'facts',case when f.revision is null then v.facts else '{}'::jsonb end,
   'analysis',coalesce(v.analysis,f.analysis),
   'model',case when f.revision is null then v.model else 'HydraStack-v2.4/qwen2.5:14b' end,
   'analysed_at',coalesce(v.analysed_at,f.processed_at))
   || case when f.revision is null then '{}'::jsonb else jsonb_build_object(
      'review_fields',f.pending,'export_requirements',f.eligibility) end
 from career_feed.job_versions v join career_feed.listings l on l.id=v.job_id
 join public.jobs j on j.id=v.job_id and j.description=v.raw_description
 left join hs_worker23.field_results f on f.revision=v.revision and v.analysis is null and v.lease is null
     and v.retry_after='infinity' and exists(select from hs_worker23.work w where w.revision=v.revision and w.mode='live' and w.state='review')
 where v.job_id=listing_id order by v.revision desc limit 1
$$;
