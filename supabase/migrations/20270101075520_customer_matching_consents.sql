-- Deploy with the matching sign-up client and Confirm Email enabled.
-- Append-only receipts. Upload consent is a separate event from a save.
create table public.customer_matching_consents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  surface text not null check (surface in ('registration', 'profile', 'company')),
  notice_version text not null check (notice_version = '2027-01-01.1'),
  accepted_at timestamptz not null default clock_timestamp(),
  accepted_job_matching boolean not null default true check (accepted_job_matching),
  accepted_terms boolean,
  check (case when surface = 'registration' then accepted_terms is true
              else accepted_terms is null end)
);
create index customer_matching_consents_owner_time
  on public.customer_matching_consents (owner_id, accepted_at desc);

alter table public.customer_matching_consents enable row level security;
revoke all on public.customer_matching_consents from public, anon, authenticated;
grant insert (owner_id, surface, notice_version) on public.customer_matching_consents to authenticated;
create policy record_own_resume_consent on public.customer_matching_consents
  for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and coalesce((select auth.jwt()) -> 'is_anonymous', 'false'::jsonb) = 'false'::jsonb
    and surface in ('profile', 'company')
    and notice_version = '2027-01-01.1'
  );

-- Only the Auth insert trigger can write a registration on a user's behalf.
-- Auth has no customer JWT at this point. Take the owner from NEW.id and
-- treat user metadata solely as the submitted answers, never as permissions.
create schema matching_consent_private;
revoke all on schema matching_consent_private from public, anon, authenticated;
create function matching_consent_private.record_registration()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  answers jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  confirmed boolean;
  invited boolean;
begin
  if new.raw_app_meta_data ->> 'provider' is distinct from 'email'
     or nullif(new.encrypted_password, '') is null then
    return new;
  end if;

  -- Auth can set invitation or admin confirmation flags later in the
  -- creating transaction. Check those flags at commit, keeping the original
  -- answers. Invitations and confirmed administrative imports need no receipt.
  select u.email_confirmed_at is not null, u.invited_at is not null
    into confirmed, invited from auth.users u where u.id = new.id;
  if not found or invited then
    return new;
  end if;
  if confirmed and not (answers ?| array['matching_notice_version', 'accepted_terms', 'accepted_job_matching']) then
    return new;
  end if;

  if answers ->> 'matching_notice_version' is distinct from '2027-01-01.1'
     or answers -> 'accepted_terms' is distinct from 'true'::jsonb
     or answers -> 'accepted_job_matching' is distinct from 'true'::jsonb then
    raise exception 'Accept the current terms and job matching notice to register.'
      using errcode = '23514';
  end if;
  insert into public.customer_matching_consents (owner_id, surface, notice_version, accepted_terms)
    values (new.id, 'registration', answers ->> 'matching_notice_version', true);
  return new;
end;
$$;
revoke all on function matching_consent_private.record_registration() from public, anon, authenticated;

create constraint trigger customer_matching_registration
  after insert on auth.users deferrable initially deferred
  for each row execute function matching_consent_private.record_registration();
