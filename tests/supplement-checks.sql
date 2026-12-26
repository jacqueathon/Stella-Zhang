begin;
do $$
declare
 record_set jsonb:=jsonb_build_object('source','lukebarousse/data_jobs',
 'digest','635241ed09ccee18bdae1f83b45f26d6759e0aa2513c529f6190e9054062436c',
 'rows',(select jsonb_agg(jsonb_build_object('company',label,'day',day,'place',place,'identity',repeat(token,64)))
 from (values
 ('Rivian','2023-02-10','Irvine, CA','a'),
 ('Rivian','2023-02-10','San Diego, CA','b'),
 ('Unknown Employer','2023-02-10','Irvine, CA','c'),
 ('Rivian','2024-01-01','Irvine, CA','d')) x(label,day,place,token)));
begin
 if has_function_privilege('anon','public.hs_supplement_status_v1()','execute')
 or has_schema_privilege('authenticated','hs_supplement','usage')
 or has_schema_privilege('service_role','hs_supplement','usage')
 then raise exception 'Access changed'; end if;
 if hs_supplement.ingest(record_set)<>1 then raise exception 'Eligibility'; end if;
 if hs_supplement.ingest(record_set)<>0 then raise exception 'Replay'; end if;
end $$;
select count(*) fixtures from hs_supplement.facts where identity_key=repeat('a',64);
rollback;
