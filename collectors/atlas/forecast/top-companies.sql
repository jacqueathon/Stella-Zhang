-- Applied independently in Supabase. Replay once on a clean schema only.
-- Archive observations are samples, never covered quarters or training labels.
-- Files are queued from existing vetted revisions. One fetch per hour at most under cron.
-- Monitor with select * from atlas_top.coverage and select provider,state,count(*) from atlas_top.files group by 1,2.
create schema atlas_top;
revoke all on schema atlas_top from public,anon,authenticated,service_role;
create table atlas_top.targets(name text primary key,aliases text[] not null);
insert into atlas_top.targets values
('AEG Worldwide',array['aegworldwide','anschutzentertainmentgroup']),
('AbbVie / Allergan Aesthetics',array['abbvieallerganaesthetics','abbvie','allerganaesthetics','allergan']),
('Capital Group',array['capitalgroup','thecapitalgroupcompanies','capitalgroupcompanies']),
('Disney / Disneyland Resort',array['disneydisneylandresort','disney','thewaltdisneycompany','waltdisneyimagineering','disneylandresort','waltdisneycompany','disneyexperiences']),
('DoorDash',array['doordash']),
('Edwards Lifesciences',array['edwardslifesciences','edwardslifesciencescorporation']),
('Experian',array['experian']),
('Fanatics Collectibles',array['fanaticscollectibles']),
('Hyundai Motor America',array['hyundaimotoramerica','hyundaimotoramericainc']),
('ITT Cannon',array['ittcannon','ittcannonllc']),
('Ingram Micro',array['ingrammicro']),
('Match Group',array['matchgroup']),
('Naughty Dog',array['naughtydog']),
('PIMCO',array['pimco','pacificinvestmentmanagementcompany']),
('Pacific Life',array['pacificlife']),
('PlayStation Global',array['playstationglobal','playstation','sonyinteractiveentertainment']),
('Red Bull',array['redbull','redbullnorthamerica']),
('Reddit',array['reddit']),
('Rivian',array['rivian','rivianautomotive']),
('Rocket Lab',array['rocketlab','rocketlabusa','rocketlabcorporation']),
('Roku',array['roku','rokuinc']),
('SpaceX',array['spacex','spaceexplorationtechnologies']),
('TCL North America',array['tclnorthamerica','tclnorthamericainc']),
('Taco Bell',array['tacobell','tacobellcorp']),
('The Trade Desk',array['thetradedesk','thetradedeskinc']),
('Twitch',array['twitch','twitchinteractive']),
('Veeva Systems',array['veevasystems']),
('ZipRecruiter',array['ziprecruiter']);
create table atlas_top.files(
 provider text, revision text check(revision ~ '^[a-f0-9]{40}$'), observed date not null,
 request_id bigint unique, requested timestamptz, attempts int default 0, state text default 'pending',
 matched int, primary key(provider,revision));
create table atlas_top.posts(
 employer text references atlas_top.targets, source text, native text, reported date, observed date not null,
 title text, source_url text, primary key(employer,source,native),check(reported<=observed));
alter table atlas_top.targets enable row level security;
alter table atlas_top.files enable row level security;
alter table atlas_top.posts enable row level security;
revoke all on all tables in schema atlas_top from public,anon,authenticated,service_role;
create function atlas_top.local_city(loc text) returns boolean language sql immutable strict set search_path=pg_catalog as $$
 select trim(loc) ~* '^(Aliso Viejo|Anaheim|Brea|Buena Park|Costa Mesa|Cypress|Dana Point|Fountain Valley|Fullerton|Garden Grove|Huntington Beach|Irvine|La Habra|La Palma|Laguna Beach|Laguna Hills|Laguna Niguel|Laguna Woods|Lake Forest|Los Alamitos|Mission Viejo|Newport Beach|Orange|Placentia|Rancho Santa Margarita|San Clemente|San Juan Capistrano|Santa Ana|Seal Beach|Stanton|Tustin|Villa Park|Westminster|Yorba Linda|Foothill Ranch|Newport Coast|Rancho Mission Viejo|Agoura Hills|Alhambra|Arcadia|Artesia|Avalon|Azusa|Baldwin Park|Bell|Bell Gardens|Bellflower|Beverly Hills|Bradbury|Burbank|Calabasas|Carson|Cerritos|Claremont|Commerce|Compton|Covina|Cudahy|Culver City|Diamond Bar|Downey|Duarte|El Monte|El Segundo|Gardena|Glendale|Glendora|Hawaiian Gardens|Hawthorne|Hermosa Beach|Hidden Hills|Huntington Park|Industry|City of Industry|Inglewood|Irwindale|La Cañada Flintridge|La Habra Heights|La Mirada|La Puente|La Verne|Lakewood|Lancaster|Lawndale|Lomita|Long Beach|Los Angeles|Lynwood|Malibu|Manhattan Beach|Maywood|Monrovia|Montebello|Monterey Park|Norwalk|Palmdale|Palos Verdes Estates|Paramount|Pasadena|Pico Rivera|Pomona|Rancho Palos Verdes|Redondo Beach|Rolling Hills|Rolling Hills Estates|Rosemead|San Dimas|San Fernando|San Gabriel|San Marino|Santa Clarita|Santa Fe Springs|Santa Monica|Sierra Madre|Signal Hill|South El Monte|South Gate|South Pasadena|Temple City|Torrance|Vernon|Walnut|West Covina|West Hollywood|Westlake Village|Whittier|Marina del Rey|Playa Vista|Woodland Hills|Venice|Sherman Oaks|Hollywood|Van Nuys|Universal City|Chatsworth|Northridge|Valencia|Encino|Sylmar|Canoga Park|Rowland Heights|Westwood),\s*(CA|California)\M'
$$;
create function atlas_top.refresh_sources() returns void language plpgsql set search_path=pg_catalog as $$
begin
 insert into atlas_top.files(provider,revision,observed)
 select repository,revision,min(observed) from atlas_metrics.history_snapshots
 where repository in ('New-Grad-Positions','Summer2026-Internships') and observed>=date '2024-01-01' group by 1,2
 union all select 'jobright',revision,min(observed) from atlas_metrics.pro_runs where provider='jobright' and revision ~ '^[a-f0-9]{40}$' group by 2
 on conflict do nothing;
 insert into atlas_top.posts
 select t.name,'professional/'||v.provider,v.native,v.reported,v.observed,left(v.title,300),split_part(v.url,'?',1)
 from atlas_metrics.pro_vacancies v join atlas_top.targets t on t.name=v.employer
 where v.reported<=v.observed and v.category is not null and v.native is not null
 on conflict do nothing;
 insert into atlas_top.posts
 select t.name,'regional',j.id::text,null,(j.first_seen_at at time zone 'America/Los_Angeles')::date,left(j.title,300),split_part(j.source_url,'?',1)
 from public.jobs j join public.companies c on c.id=j.company_id join atlas_top.targets t on t.name=c.name
 where j.first_seen_at is not null and exists(select from regexp_split_to_table(j.location,';') loc where atlas_top.local_city(loc))
 on conflict do nothing;
 insert into atlas_top.posts
 select t.name,'workday',j.requisition,null,(j.first_seen_at at time zone 'America/Los_Angeles')::date,left(j.title,300),split_part(j.source_url,'?',1)
 from public.workday_daily_jobs j join public.collector_sources c on c.id=j.source_id join atlas_top.targets t on t.name=c.employer_name
 where j.first_seen_at is not null and j.requisition is not null and atlas_top.local_city(j.location)
 on conflict do nothing;
end $$;
create function atlas_top.next_file() returns bigint language plpgsql set search_path=pg_catalog as $$
declare f record; req bigint; u text;
begin
 if not pg_try_advisory_xact_lock(hashtext('atlas-top-history')) or pg_database_size(current_database())>360000000
 or exists(select from atlas_top.files where state='waiting' or (state in ('http-403','http-429') and requested>now()-interval '24 hours')) then return null;end if;
 select * into f from atlas_top.files where attempts<3 and state<>'done' and (requested is null or requested<now()-interval '1 day')
 order by attempts,observed desc,provider limit 1 for update skip locked;
 if not found then return null;end if;
 u:=case when f.provider='jobright' then 'https://raw.githubusercontent.com/jobright-ai/Daily-H1B-Jobs-In-Tech/'||f.revision||'/README.md'
 when f.provider in ('New-Grad-Positions','Summer2026-Internships') then 'https://raw.githubusercontent.com/SimplifyJobs/'||f.provider||'/'||f.revision||'/.github/scripts/listings.json' end;
 if u is null then raise exception 'unexpected provider';end if;
 req:=net.http_get(url:=u,timeout_milliseconds:=25000);
 update atlas_top.files set request_id=req,requested=now(),attempts=attempts+1,state='waiting' where provider=f.provider and revision=f.revision;
 return req;
end $$;
revoke execute on all functions in schema atlas_top from public,anon,authenticated,service_role;

create or replace function atlas_top.refresh_sources() returns void language plpgsql set search_path=pg_catalog as $$
begin
 insert into atlas_top.files(provider,revision,observed)
 select repository,revision,min(observed) from atlas_metrics.history_snapshots
 where repository in ('New-Grad-Positions','Summer2026-Internships') and observed>=date '2024-01-01' group by 1,2
 union all select 'jobright',revision,min(observed) from atlas_metrics.pro_runs where provider='jobright' and revision ~ '^[a-f0-9]{40}$' group by 2
 on conflict do nothing;
 insert into atlas_top.posts
 select t.name,'professional/'||v.provider,v.native,v.reported,v.observed,left(v.title,300),split_part(v.url,'?',1)
 from atlas_metrics.pro_vacancies v join atlas_top.targets t on t.name=v.employer
 where v.reported<=v.observed and v.category is not null and v.native is not null
 on conflict do nothing;
 insert into atlas_top.posts
 select t.name,'regional',j.id::text,null,(j.first_seen_at at time zone 'America/Los_Angeles')::date,left(j.title,300),split_part(j.source_url,'?',1)
 from public.jobs j join public.companies c on c.id=j.company_id join atlas_top.targets t on t.name=c.name
 where j.first_seen_at is not null and exists(select from regexp_split_to_table(j.location,';') loc where atlas_top.local_city(regexp_replace(trim(loc),'^(United States, |Office - )','','i'))
 or (trim(loc) like 'California - %' and atlas_top.local_city(substr(trim(loc),14)||', CA'))
 or (t.name='The Trade Desk' and trim(loc) in ('Los Angeles','Irvine')))
 on conflict do nothing;
 insert into atlas_top.posts
 select t.name,'workday',j.requisition,null,(j.first_seen_at at time zone 'America/Los_Angeles')::date,left(j.title,300),split_part(j.source_url,'?',1)
 from public.workday_daily_jobs j join public.collector_sources c on c.id=j.source_id join atlas_top.targets t on t.name=c.employer_name
 where j.first_seen_at is not null and j.requisition is not null and atlas_top.local_city(j.location)
 on conflict do nothing;
end $$;

create function atlas_top.harvest() returns int language plpgsql set search_path=pg_catalog as $$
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
   )
   insert into atlas_top.posts
   select name,'simplify',id,dt,f.observed,left(title,300),split_part(url,'?',1)
   from ads join aliases on alias=regexp_replace(lower(company_name),'[^a-z0-9]','','g')
   where dt between '2024-01-01' and f.observed and id ~ '^[a-f0-9-]{36}$' and length(title)>0 and url ~ '^https://[^[:space:]]+$'
   and exists(select from json_array_elements_text(case when json_typeof(locations)='array' then locations else '[]'::json end) loc where atlas_top.local_city(loc))
   on conflict(employer,source,native) do update set observed=least(atlas_top.posts.observed,excluded.observed)
   where atlas_top.posts.observed>excluded.observed;
 end if;
 get diagnostics n=row_count;
 update atlas_top.files set state='done',matched=n where request_id=f.request_id;
 return n;
 exception when others then update atlas_top.files set state='parse-'||sqlstate where request_id=f.request_id; return 0;
 end;
end $$;
revoke execute on all functions in schema atlas_top from public,anon,authenticated,service_role;


create view atlas_top.coverage with (security_invoker=true) as
select name,count(native) records,count(reported) dated,count(distinct date_trunc('quarter',reported::timestamp)) sampled_quarters,min(reported) earliest,max(observed) last_seen
from atlas_top.targets left join atlas_top.posts on employer=name group by name;
revoke all on atlas_top.coverage from public,anon,authenticated,service_role;

create function public.atlas_top_outlook_v1() returns jsonb language sql stable security definer set search_path='' as $$
 with latest as (select ran_at,predictions from atlas_forecast.runs where ran_at between now()-interval '72 hours' and now() order by ran_at desc limit 1)
 select jsonb_build_object('as_of',ran_at,'rows',coalesce((
 select jsonb_agg(jsonb_build_object('employer',name,'year',2027,'quarter',extract(quarter from p.target),'probability',estimate,'samples',train_n) order by name,target)
 from jsonb_to_recordset(predictions) p(employer text,target date,estimate numeric,train_n int,cohort text,reviewed boolean,calibrated boolean)
 join atlas_top.targets on name=p.employer
 where p.cohort='reconstructed' and p.target in ('2027-01-01','2027-04-01','2027-07-01','2027-10-01')
 and not p.reviewed and not p.calibrated and train_n>0 and estimate between 0 and 1
 ),'[]'::jsonb)) from latest
$$;
revoke all on function public.atlas_top_outlook_v1() from public,anon,authenticated,service_role;
grant execute on function public.atlas_top_outlook_v1() to authenticated;
notify pgrst,'reload schema';
select cron.schedule('atlas-top-index-v1','23 18 * * *','select atlas_top.refresh_sources()');
select cron.schedule('atlas-top-fetch-v1','7 * * * *','select atlas_top.next_file()');
select cron.schedule('atlas-top-parse-v1','11 * * * *','select atlas_top.harvest()');
