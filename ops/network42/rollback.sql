-- Reversible quarantine. Stop workers, export and verify a restricted backup first.
begin;
revoke all on function public.net42_review(jsonb) from authenticated;
revoke all on function net42.review(jsonb) from authenticated;
revoke all on schema net42 from authenticated;
do $$
begin
 if exists(select from pg_roles where rolname='net42_worker') then
  revoke usage on schema net42 from net42_worker;
 end if;
end$$;
alter function public.net42_review(jsonb) rename to net42_review_disabled;
alter schema net42 rename to net42_quarantine;
commit;
