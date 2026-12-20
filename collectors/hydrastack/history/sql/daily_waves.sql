-- Apply once after review. Snapshot data contains only employer-level ad counts.
begin;
create table career_feed.atlas_activity (
 employer text primary key,
 seasonal jsonb not null check(jsonb_typeof(seasonal)='object'),
 observed timestamptz not null,
 calculated timestamptz not null,
 total integer not null check(total>0),
 matched integer not null check(matched>=0),
 functions integer not null check(functions between 0 and 24),
 unknown integer not null check(unknown>=0),
 check(matched+unknown<=total and matched>=2*functions and (functions=0)=(matched=0))
);
alter table career_feed.atlas_activity enable row level security;
revoke all on career_feed.atlas_activity from public, anon, authenticated;
grant select on career_feed.atlas_activity to authenticated;
create policy read_activity on career_feed.atlas_activity for select to authenticated using(true);

create function public.atlas_wave_input() returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('at',now(),'history',(
   select jsonb_agg(jsonb_build_object('employer',employer,'company_id',company_id,'source_type',source_type,
    'quarter',quarter,'covered',covered,'new_titles',new_titles))
   from atlas_metrics.quarter_evidence
 ),'samples',(
   select coalesce(jsonb_agg(to_jsonb(s)),'[]'::jsonb) from (
    select employer,provider,y,q,sum(n)::integer ads,count(*) groups,
           count(*) filter(where n>=2) multi from (
      select employer,provider,extract(year from reported)::int y,
        extract(quarter from reported)::int q,category,count(distinct native) n
      from atlas_metrics.pro_vacancies
      where reported>=date '2025-01-01' and reported<date '2027-01-01'
        and reported<date_trunc('quarter',now() at time zone 'America/Los_Angeles')::date
        and category is not null
      group by 1,2,3,4,5
    ) categories group by employer,provider,y,q
   ) s
 ),'feed',(
   select jsonb_agg(to_jsonb(t)) from (
    select employer,max(last_seen) observed,jsonb_agg(jsonb_build_array(title,n)) titles
    from (select employer,title,count(*) n,max(observed) last_seen
          from career_feed.listings group by employer,title) d group by employer
   ) t
 ));
$$;
create function public.save_atlas_activity(batch jsonb,stamp timestamptz) returns integer
language plpgsql security definer set search_path='' as $$
declare saved integer;
begin
 if stamp is null or stamp not between now()-interval '1 hour' and now()+interval '1 minute'
    or batch is null or jsonb_typeof(batch)<>'array' or jsonb_array_length(batch)=0 then
   raise exception 'Invalid activity input';
 end if;
 insert into career_feed.atlas_activity as a(employer,observed,calculated,total,matched,functions,unknown,seasonal)
 select employer,observed,stamp,total,matched,functions,unknown,seasonal
 from jsonb_to_recordset(batch) as b(employer text,observed timestamptz,total integer,
     matched integer,functions integer,unknown integer,seasonal jsonb)
 on conflict(employer) do update set observed=excluded.observed,calculated=excluded.calculated,
 total=excluded.total,matched=excluded.matched,functions=excluded.functions,unknown=excluded.unknown,seasonal=excluded.seasonal
 where a.calculated<=excluded.calculated;
 get diagnostics saved=row_count;
 if saved<>jsonb_array_length(batch) then raise exception 'Stale snapshot'; end if;
 delete from career_feed.atlas_activity where calculated<now()-interval '48 hours';
 return saved;
end $$;
revoke all on function public.atlas_wave_input(), public.save_atlas_activity(jsonb,timestamptz)
 from public, anon, authenticated;
grant execute on function public.atlas_wave_input(), public.save_atlas_activity(jsonb,timestamptz)
 to service_role;

-- Keep the existing invoker's rights and role-title response.
create or replace function public.atlas_role_titles(p_employer text) returns jsonb
language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('observed',max(last_seen),'titles',
   coalesce(jsonb_agg(jsonb_build_array(title,n) order by title),'[]'::jsonb),
   'activity',(select to_jsonb(a) from career_feed.atlas_activity a
      where a.employer=p_employer and a.calculated>now()-interval '48 hours'))
 from (select title,count(*) n,max(observed) last_seen from career_feed.listings
       where employer=p_employer group by title) titles;
$$;
revoke all on function public.atlas_role_titles(text) from public,anon;
grant execute on function public.atlas_role_titles(text) to authenticated;
notify pgrst,'reload schema';
commit;
