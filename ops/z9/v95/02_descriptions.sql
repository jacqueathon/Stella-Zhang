set local lock_timeout='1500ms';
create or replace function z2_v95.department(t text) returns text language sql immutable parallel safe
 set search_path=pg_catalog as $$
 select case
 when t ~* 'information security|cybersecurity|service desk' then 'IT and security'
 when t ~* 'lab tech|laboratory' then 'laboratory'
 when t ~* 'leasing consultant|property manager|custodian' then 'facilities'
 when t ~* 'project analyst|project manager' then 'project management'
 when t ~* 'investment|loan officer|FP&A|tax manager|tax associate|manager, tax' then 'finance'
 when t ~* 'CRM analyst|media planner|media strategy|social media' then 'marketing'
 when t ~* 'recruit|talent acquisition|human resources' then 'people'
 when t ~* 'marketing|campaign|brand manager|public relations' then 'marketing'
 when t ~* 'sales|account executive|business development' then 'sales'
 when t ~* 'merchandis|warehouse|operations|logistics|supply chain' then 'operations'
 when t ~* 'finance|accountant|accounting|financial|controller' then 'finance'
 when t ~* 'legal|counsel|paralegal' then 'legal'
 when t ~* 'data scientist|analytics|data analyst' then 'analytics'
 when t ~* 'engineer|developer' then 'engineering'
 when t ~* 'product manager|product management' then 'product'
 when t ~* 'designer|design lead' then 'design'
 when t ~* 'customer success|customer support' then 'support'
 else 'unknown' end $$;
insert into z2_v95.notes values
 ('Rexford Industrial','earnings','transcript','2026-10-23','Q3 call, portfolio level',
 'Management identified occupancy as a priority for supporting leasing and revenue.',
 'https://stockanalysis.com/stocks/rexr/transcripts/715231-q3-2026/',false);

-- Plain text for analysis only. Preserve original source in jobs. Fail closed on residual tags.
create function z2_v95.clean(raw text) returns text
 language plpgsql immutable strict set search_path=pg_catalog as $$
declare t text := raw; tag text; m text[]; code int;
begin
 if t ~* '&lt;/?[a-z]' then
 t:=replace(replace(t,'&lt;','<'),'&gt;','>');
 end if;
 foreach tag in array array['script','style','iframe','noscript','svg'] loop
 if t ~* ('<'||tag||'\M') then
 t:=regexp_replace(t,'<'||tag||'\M[^>]*>.*?</'||tag||'\s*>',' ','gi');
 if t ~* ('<'||tag||'\M') then return null; end if;
 end if;
 end loop;
 t:=regexp_replace(t,'<!--.*?-->',' ','g');
 t:=regexp_replace(t,'</?(p|div|br|li|ul|ol|h[1-6]|tr|section)\M[^>]*>',E'\n','gi');
 t:=regexp_replace(t,'</?[a-zA-Z][^<>]*>',' ','g');
 t:=replace(replace(t,'&amp;','&'),'&amp;','&');
 t:=replace(replace(replace(replace(replace(t,'&nbsp;',' '),'&quot;','"'),'&apos;',chr(39)),'&lt;','<'),'&gt;','>');
 t:=replace(replace(replace(replace(t,'&rsquo;','’'),'&lsquo;','‘'),'&ndash;','–'),'&mdash;','—');
 t:=replace(t,'&trade;','™');
 for m in select distinct regexp_matches(t,'&#([0-9]{1,7});','g') loop
 code:=m[1]::int;
 if code between 32 and 1114111 and code not between 55296 and 57343 then
 t:=replace(t,'&#'||m[1]||';',chr(code)); end if;
 end loop;
 if t ~* '</?[a-z][^<>]*>|&lt;/?[a-z]' then return null; end if;
 return nullif(trim(both E' \n' from regexp_replace(regexp_replace(t,E'[ \t\r ]+',' ','g'),E' *\n[ \n]*',E'\n','g')),'');
end $$;
create view z2_v95.descriptions with (security_invoker=true) as
select company_id,employer,job_id,revision,title,location,url,observed,
 z2_v95.department(title) inferred_function,z2_v95.clean(description) body
from z2_v95.jobs;
revoke all on z2_v95.descriptions from public,anon,authenticated,service_role;
revoke all on function z2_v95.clean(text) from public,anon,authenticated,service_role;
select z2_v95.clean('&lt;p&gt;A &amp;amp; B&lt;/p&gt;&lt;script&gt;bad&lt;/script&gt;&lt;p&gt;C&lt;/p&gt;') sample;
