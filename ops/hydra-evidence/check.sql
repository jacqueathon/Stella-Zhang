-- Read-only assertions for an operator after a refresh, including an empty inbox.
do $checks$
declare
  n int;
  obj regclass;
begin
  foreach obj in array array['hydra_intel.evidence_v24'::regclass,'hydra_intel.revenue_v24'::regclass,
    'hydra_intel.pending_v24'::regclass,'hydra_intel.briefs_v24'::regclass] loop
    if has_table_privilege('anon',obj,'select,insert,update,delete')
       or has_table_privilege('authenticated',obj,'select,insert,update,delete')
       or has_table_privilege('service_role',obj,'select,insert,update,delete')
       then raise exception 'Unexpected access to %',obj; end if;
  end loop;
  if not (select relrowsecurity from pg_class where oid='hydra_intel.evidence_v24'::regclass)
    then raise exception 'RLS is required'; end if;
  select count(*) into n from hydra_intel.briefs_v24;
  if n=0 or n<>(select count(*) from public.companies)
    or n<>(select count(distinct company_id) from hydra_intel.briefs_v24)
    then raise exception 'Incomplete roster'; end if;
  if exists (select from hydra_intel.briefs_v24 b where
       b.draft->>'state' is distinct from 'private_draft'
       or b.draft->>'employer' is distinct from b.employer
       or jsonb_array_length(b.draft->'revenue_series') not in (0,6)
       or (b.draft->>'hypothesis' is null)<>(b.draft->>'alternative' is null)
       or (b.draft->>'fresh'<>'true' and b.draft->>'hypothesis' is not null)
       or b.draft ?| array['review_leads','ir_documents','summary','ir_review'])
    then raise exception 'Invalid private brief'; end if;
  if exists (select from hydra_intel.briefs_v24 b, jsonb_array_elements(draft->'updates') u
    where not exists (select 1 from hydra_intel.evidence_v24 e
       where e.company_id=b.company_id and e.employer=u->>'employer'
       and e.url=u->>'url' and e.fact=u->>'fact' and e.published=(u->>'date')::date))
    then raise exception 'Unreviewed item'; end if;
end $checks$;
