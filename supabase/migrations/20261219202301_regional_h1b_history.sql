-- Private petitioner history. Each version contains a whole year of regional aggregates.
create table if not exists public.regional_h1b_snapshots (
 fiscal_year integer not null check (fiscal_year between 2024 and 2100),
 revision text not null check (revision ~ '^[a-f0-9]{40}$'),
 source_url text not null,
 source_rows integer not null check(source_rows >= 40000),
 entries jsonb not null check(jsonb_array_length(entries) between 1000 and source_rows),
 regional_rows integer generated always as (jsonb_array_length(entries)) stored,
 imported_at timestamptz not null default now(),
 primary key(fiscal_year,revision)
);
alter table public.regional_h1b_snapshots enable row level security;
revoke all on public.regional_h1b_snapshots from public,anon,authenticated,service_role;
grant select,insert on public.regional_h1b_snapshots to service_role;

create or replace view public.regional_h1b_history with (security_invoker=true) as
select s.fiscal_year,e->>0 employer_name,e->>1 employer_key,e->>2 city,e->>3 region,
 (e->>4)::integer new_employment_approvals,(e->>5)::integer continuation_approvals,
 (e->>6)::integer change_employer_approvals,(e->>7)::integer total_approvals,
 (e->>8)::integer total_denials,s.source_url,s.imported_at
from (select distinct on (fiscal_year) * from public.regional_h1b_snapshots
 order by fiscal_year,imported_at desc) s cross join lateral jsonb_array_elements(s.entries) e;
revoke all on public.regional_h1b_history from public,anon,authenticated;
grant select on public.regional_h1b_history to service_role;
comment on view public.regional_h1b_history is 'USCIS mirror. Petitioner location, not worksite. Totals include all six approval categories. Never add LCA counts. Years may be partial.';
-- Verified public Greenhouse listings. Respect existing paused or pending sources.
insert into public.collector_sources (employer_name,company_website,industry,provider,board_token,board_url,enabled,validation_status,region_filter)
select employer,website,industry,'greenhouse',token,'https://job-boards.greenhouse.io/'||token,true,'verified','oc_la'
from (values
 ('Eggs Unlimited','https://www.eggsunlimited.com','Food distribution','eggsunlimited'),
 ('Mercer Advisors','https://www.merceradvisors.com','Wealth management','merceradvisors'),
 ('DoorDash','https://www.doordash.com','Technology','doordashusa'),
 ('Reddit','https://www.reddit.com','Technology','reddit'),
 ('Discord','https://discord.com','Technology','discord'),
 ('Twitch','https://www.twitch.tv','Technology','twitch')
) as verified(employer,website,industry,token)
on conflict(provider,board_token) do nothing;
