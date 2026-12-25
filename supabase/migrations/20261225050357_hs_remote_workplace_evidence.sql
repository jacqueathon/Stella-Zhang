-- Keep complete evidence, including contradictory workplace labels, in history.
create function hs_remote.workplace_conflict(body text) returns boolean
language sql immutable strict set search_path='' as $$
 select body ~* '(#LI-(Hybrid|On-?Site)\M|\m(this (role|position|job) is (an? )?(hybrid (role|position|job)|hybrid[,.]|on[- ]?site (role|position|job))|not (an? |fully )?remote (role|position|job)|not eligible for remote work|employees are expected to work onsite each|workplace type:[[:space:]]*(hybrid|on[- ]?site)))'
$$;
revoke all on function hs_remote.workplace_conflict from public,anon,authenticated,service_role;

create table hs_remote.conflicts(version_id bigint primary key references hs_remote.versions);
alter table hs_remote.conflicts enable row level security;
create function hs_remote.classify() returns trigger language plpgsql set search_path='' as $$
begin
 if hs_remote.workplace_conflict(new.payload->>'description') then
   insert into hs_remote.conflicts values(new.id) on conflict do nothing;
 end if;
 return new;
end $$;
revoke all on function hs_remote.classify from public,anon,authenticated,service_role;
create trigger classify_remote after insert on hs_remote.versions for each row execute function hs_remote.classify();
insert into hs_remote.conflicts select id from hs_remote.versions
 where hs_remote.workplace_conflict(payload->>'description') on conflict do nothing;

CREATE OR REPLACE FUNCTION public.hs_remote_jobs(scope text, keywords text DEFAULT ''::text, place text DEFAULT ''::text, company text DEFAULT ''::text, page_number integer DEFAULT 1, h1b text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 with listings as materialized (
 select distinct on (v.payload->>'url') c.employer_name employer,
 split_part(split_part(c.company_website,'://',2),'/',1) domain,
 v.payload->>'title' title,v.payload->>'location' location,v.payload->>'url' url,
 s.observed,v.id version_id
 from hs_remote.latest s join public.collector_sources c on c.id=s.source_id
 join hs_remote.seen a on a.scan=s.id join hs_remote.versions v on v.id=a.version
 where c.enabled and c.validation_status='verified'
 and not exists(select from hs_remote.conflicts excluded where excluded.version_id=v.id) and s.observed>now()-interval '24 hours'
 and (scope='us' or (scope='ca' and v.payload->>'scope'='ca'))
 and (coalesce(h1b,'')='' or exists(select from public.atlas_h1b_summary() h where h.employer=c.employer_name
 and ((h1b='new' and h.new_employment>0) or (h1b='any' and h.approvals>0))))
 order by v.payload->>'url',s.observed desc,v.id desc
 ), matches as materialized (
 select * from listings l where strpos(lower(l.title||' '||l.employer),lower(left(trim(keywords),100)))>0
 and strpos(lower(l.location),lower(left(trim(place),80)))>0 and (company='' or l.employer=company)
 ), batch as (
 select * from matches order by observed desc,version_id limit 20 offset ((greatest(1,least(page_number,100000))-1)*20)
 )
 select jsonb_build_object('total',(select count(*) from matches),'updated',(select max(observed) from listings),
 'employers',(select coalesce(jsonb_agg(distinct employer order by employer),'[]') from listings),
 'rows',(select coalesce(jsonb_agg(to_jsonb(b)||jsonb_build_object('remoteText',v.payload->>'description') order by b.observed desc,b.version_id),'[]')
 from batch b join hs_remote.versions v on b.version_id=v.id))
$function$;
do $$
begin
 if exists(select from (values
 ('This role is hybrid, with two days onsite.',true),
 ('#LI-Hybrid',true),('#LI-Onsite',true),('Not a remote position',true),
 ('Support hybrid cloud environments',false),('Occasional onsite meetings',false),
 ('Remote, United States',false),('Work with onsite teams',false)
 ) t(body,expected) where hs_remote.workplace_conflict(body) is distinct from expected)
 then raise exception 'Unexpected remote classification'; end if;
end $$;
