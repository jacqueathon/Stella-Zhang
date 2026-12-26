-- Keep independent archived observations for recycled IDs. Never move a later posting before its reported date.
create table atlas_top.poster_history (
 employer text not null, provider text not null, revision text not null, native text not null,
 reported date not null, observed date not null, title text not null, source_url text not null,
 primary key(provider,revision,employer,native,reported), check(reported<=observed)
);
alter table atlas_top.poster_history enable row level security;
revoke all on atlas_top.poster_history from public,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION atlas_top.harvest()
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
AS $function$
declare f record; body text; code int; n int;
begin
 select * into f from atlas_top.files where state='waiting' limit 1 for update skip locked;
 if not found then return 0;end if;
 select status_code,content into code,body from net._http_response where id=f.request_id;
 if code is null and f.requested>now()-interval '20 minutes' then return 0;end if;
 if code is distinct from 200 or coalesce(octet_length(body),0) not between 100 and 35000000 then
   update atlas_top.files set state='http-'||coalesce(code::text,'timeout') where request_id=f.request_id;return 0;
 end if;
 begin
 if f.provider='jobright' then
   if strpos(body,'Date Posted')=0 or strpos(body,'jobright.ai/jobs/info/')=0 then raise exception 'schema';end if;
   with cells as (select string_to_array(trim(both '|' from trim(l)),'|') c from string_to_table(body,E'\n') l where l like '%jobright.ai/jobs/info/%'),
   ads as (select trim(c[2]) title,trim(c[4]) loc,trim(c[7]) dt,substring(c[1] from '\[([^]]+)\]') firm,
     substring(c[6] from 'https://jobright\.ai/jobs/info/([0-9a-f]{24})\M') ident from cells where cardinality(c)=7)
   insert into atlas_top.posts
   select name,'professional/jobright',ident,dt::date,f.observed,left(title,300),'https://jobright.ai/jobs/info/'||ident
   from ads join atlas_top.targets on regexp_replace(lower(firm),'[^a-z0-9]','','g')=any(aliases)
   where ident is not null and atlas_top.local_city(loc) and length(title)>0 and
     case when dt ~ '^202[4-9]-[01][0-9]-[0-3][0-9]$' and pg_input_is_valid(dt,'date') then dt::date<=f.observed else false end
   on conflict do nothing;
 else
   if strpos(body,'"date_posted"')=0 or strpos(body,'"company_name"')=0 then raise exception 'schema';end if;
   with aliases as materialized (select name,unnest(aliases) alias from atlas_top.targets),
   ads as materialized (
    select company_name,title,id,url,locations,
      case when date_posted ~ '^[0-9]{10}$' then (to_timestamp(date_posted::bigint) at time zone 'UTC')::date end dt
    from json_to_recordset(body::json) x(company_name text,title text,id text,url text,locations json,date_posted text)
   ), candidates as materialized (
   select distinct on(name,id) name,id,dt,left(title,300) title,split_part(url,'?',1) link
   from ads join aliases on alias=regexp_replace(lower(company_name),'[^a-z0-9]','','g')
   where dt between '2024-01-01' and f.observed and id ~ '^[a-f0-9-]{36}$' and length(title)>0 and url ~ '^https://[^[:space:]]+$'
   and exists(select from json_array_elements_text(case when json_typeof(locations)='array' then locations else '[]'::json end) loc where atlas_top.local_city(loc))
   order by name,id,dt,title,url
   ), prior_versions as (
     insert into atlas_top.poster_history
     select c.name,f.provider,f.revision,c.id,c.dt,f.observed,c.title,c.link
     from candidates c join atlas_top.posts p on p.employer=c.name and p.source='simplify' and p.native=c.id
     where p.reported>f.observed
     on conflict do nothing
   )
   insert into atlas_top.posts
   select name,'simplify',id,dt,f.observed,title,link from candidates
   on conflict(employer,source,native) do update set observed=least(atlas_top.posts.observed,excluded.observed)
   where atlas_top.posts.observed>excluded.observed
     and atlas_top.posts.reported<=excluded.observed;
 end if;
 get diagnostics n=row_count;
 update atlas_top.files set state='done',matched=n where request_id=f.request_id;
 return n;
 exception when others then update atlas_top.files set state='parse-'||sqlstate where request_id=f.request_id; return 0;
 end;
end $function$
;
