create or replace function hs_worker23.validate_fields(d text,p jsonb,flags jsonb)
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
 eligibility:=array(select min(l) from unnest(lines) l where length(l) between 25 and 450
    and l ~* '\m(ITAR|export control|export regulations)\M'
    and l ~* 'must be|required under|eligible to obtain|citizen|lawful permanent' group by replace(l,'(ITAR),','(ITAR)') order by min(l) limit 3);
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
           or (s !~* '^(base salary|salary range|base pay|annual salary|base salary range|hourly rate)[ :]+[$][0-9][0-9,]*(\.[0-9]{1,2})?([ ]*(-|–|—|to)[ ]*[$][0-9][0-9,]*(\.[0-9]{1,2})?)?([ ]+(USD|per hour|per year|annually))?[.]?$'
             and s !~* '^[$][0-9]{1,3}([.][0-9]{2})?[ ]*[-–—][ ]*[$][0-9]{1,3}([.][0-9]{2})?/(hour|hr)([.,] .*)?$'
             and s !~* '^[$][0-9][0-9,]*[ ]*[-–—][ ]*[$][0-9][0-9,]* USD$')
           or s ~* 'stipend|bonus|reimbursement|allowance|sponsor|equity|commission|visa|ITAR|OTE\M'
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

-- Refresh the private projection only. Source and published analyses stay unchanged.
with checked as materialized (
 select w.revision,x.* from hs_worker23.work w join career_feed.job_versions v using(revision)
 join hs_worker23.field_results f using(revision)
 cross join lateral hs_worker23.validate_fields(v.description,w.body->'result',w.body->'review') x
 where w.mode='live' and w.state='review' and v.analysis is null and v.lease is null and v.retry_after='infinity'
 and not exists(select from career_feed.job_versions n where n.job_id=v.job_id and n.revision>v.revision)
)
update hs_worker23.field_results f set analysis=x.analysis,pending=x.pending,eligibility=x.eligibility,processed_at=clock_timestamp()
from checked x where x.revision=f.revision and (f.analysis,f.pending,f.eligibility) is distinct from (x.analysis,x.pending,x.eligibility);
