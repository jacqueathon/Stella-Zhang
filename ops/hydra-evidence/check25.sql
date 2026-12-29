-- Read-only post-import checks for the private pilot. Execute as an operator.
do $checks$
declare
  obj regclass;
  n int;
begin
  foreach obj in array array['hydra_intel.lead_links_v25'::regclass,
    'hydra_intel.pilot_review_v25'::regclass,'hydra_intel.inbox_v25'::regclass,
    'hydra_intel.review_input_v25'::regclass,'hydra_intel.briefs_v25'::regclass] loop
    if has_table_privilege('anon',obj,'select,insert,update,delete')
       or has_table_privilege('authenticated',obj,'select,insert,update,delete')
       or has_table_privilege('service_role',obj,'select,insert,update,delete')
       then raise exception 'Unexpected private access to %',obj; end if;
    if exists(select from pg_class where oid=obj and
       ((relkind='r' and not relrowsecurity)
       or (relkind='v' and not coalesce('security_invoker=true'=any(reloptions),false))))
       then raise exception 'Private controls missing for %',obj; end if;
  end loop;
  select count(*) into n from hydra_intel.briefs_v25;
  if n=0 or n<>(select count(*) from public.companies)
    or n<>(select count(distinct company_id) from hydra_intel.briefs_v25)
    then raise exception 'Roster mismatch'; end if;
  if exists (select from hydra_intel.briefs_v25 where draft->>'state' is distinct from 'private_draft'
    or draft ?| array['review_leads','ir_review','headline','token']
    or (draft->'pilot'='false' and draft->>'pilot_review' is not null)
    or (draft->'pilot'='true' and draft->'pilot_review'->'current' is distinct from 'true'::jsonb
      and (draft->>'hypothesis' is not null or draft->>'question' is not null)))
    then raise exception 'Invalid brief or stale interpretation'; end if;
  if exists (select from hydra_intel.briefs_v25 b,
      jsonb_array_elements(b.draft->'pilot_review'->'facts') s
      where not (b.draft->'updates' @> jsonb_build_array(s)) or s->>'employer'<>b.employer)
    then raise exception 'Citation mismatch'; end if;
end $checks$;
