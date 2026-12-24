-- Additive migration. No existing tables, functions or background jobs are modified.
begin;
create table public.customer_resume_vault (
 owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
 revision bigint not null check (revision > 0 and revision <= 9007199254740991),
 payload jsonb not null check (
   jsonb_typeof(payload)='object'
   and payload - array['resumeText','packages','style']='{}'::jsonb
   and payload ?& array['resumeText','packages','style']
   and jsonb_typeof(payload->'resumeText')='string'
   and jsonb_typeof(payload->'packages')='object'
   and jsonb_typeof(payload->'style') in ('null','object')
   and octet_length(payload::text)<=500000
 )
);
alter table public.customer_resume_vault enable row level security;
revoke all on public.customer_resume_vault from public,anon,authenticated;
grant select,delete on public.customer_resume_vault to authenticated;
grant insert (owner_id,revision,payload), update (revision,payload) on public.customer_resume_vault to authenticated;
create policy resume_vault_read on public.customer_resume_vault for select to authenticated using (owner_id=(select auth.uid()));
create policy resume_vault_insert on public.customer_resume_vault for insert to authenticated with check (owner_id=(select auth.uid()));
create policy resume_vault_update on public.customer_resume_vault for update to authenticated using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()));
create policy resume_vault_delete on public.customer_resume_vault for delete to authenticated using (owner_id=(select auth.uid()));
commit;
