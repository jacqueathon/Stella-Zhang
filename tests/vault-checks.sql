-- Run as database owner. Read-only smoke tests for the independent archive.
begin read only;
do $$
begin
 if exists(select from hs_vault.editions e left join hs_vault.bodies b using(fingerprint)
  where e.fingerprint is not null and b.body is null) then raise exception 'Orphan description'; end if;
 if exists(select from pg_class where relnamespace='hs_vault'::regnamespace and relkind in ('r','v')
  and (has_table_privilege('anon',oid,'SELECT') or has_table_privilege('authenticated',oid,'SELECT')))
 then raise exception 'Unexpected reader grant'; end if;
 if (select count(*) from hs_vault.boards)<>28 then raise exception 'Review board coverage';end if;
 if (select count(*) from cron.job where jobname in ('vault-sources-v1','vault-preserve-v1','vault-recover-v1') and active)<>3
 then raise exception 'Archive schedules disabled';end if;
 if exists(select from hs_vault.history where reported>observed) then raise exception 'Date inversion';end if;
 if exists(select from hs_vault.heads h where not exists(select from hs_vault.editions e where (e.feed,e.identity_key,e.revision)=(h.feed,h.identity_key,h.revision)))
 then raise exception 'Missing edition'; end if;
end $$;
select hs_vault.totals();
rollback;
