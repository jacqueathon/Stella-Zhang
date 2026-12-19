-- Run inside a rollback-only transaction in staging, after job-fields-v24.sql.
do $$
declare
 d text:=E'Build and maintain reliable Python and SQL systems.\nAt least five years of experience with databases.\nBase Salary: $95,000 - $125,000\nITAR: must be eligible to obtain authorisation.\nWe offer visa sponsorship.';
 p jsonb:='{"skills":["Python","SQL","invention"],"responsibilities":["Build and maintain reliable Python and SQL systems."],"qualifications":["At least five years of experience with databases."],"pay":["Base Salary: $95,000 - $125,000"],"workMode":[],"sponsorship":["We offer visa sponsorship."]}';
 flags jsonb:='["Check compensation or eligibility context"]';
 t record;
begin
 select * into strict t from hs_worker23.validate_fields(d,p,flags);
 if t.analysis->'skills'<>'["Python","SQL"]' or t.analysis->'pay'<>p->'pay' or
    t.analysis->'sponsorship'<>'[]' or cardinality(t.eligibility)<>1 or not ('sponsorship'=any(t.pending))
 then raise exception 'field separation failed';end if;
 select * into strict t from hs_worker23.validate_fields(d,p,flags||'["Unresolved pay","Review missing skills"]'::jsonb);
 if t.analysis->'pay'<>'[]' or t.analysis->'skills'<>'[]' or t.analysis->'qualifications'<>p->'qualifications'
 then raise exception 'field review leaked';end if;
 select * into strict t from hs_worker23.validate_fields(d||E'\nBonus $1,000',p,flags);
 if t.analysis->'pay'<>'[]' then raise exception 'ambiguous pay';end if;
 if exists(select from hs_worker23.validate_fields(d,p,'["Unknown problem"]'))
 or exists(select from hs_worker23.validate_fields(d,'{}',flags))
 or exists(select from hs_worker23.validate_fields('changed description',p,flags))
 then raise exception 'unsafe payload';end if;
end $$;
do $$
declare
 d text:=E'$30–$32/hour, depending on track.\nTo conform (ITAR), you must be eligible to obtain authorisation.\nTo conform (ITAR) you must be eligible to obtain authorisation.';
 p jsonb:='{"skills":[],"responsibilities":[],"qualifications":[],"workMode":[],"pay":["$30–$32/hour, depending on track."],"sponsorship":[]}';
 t record;
begin
 select * into strict t from hs_worker23.validate_fields(d,p,'["Review missing skills"]');
 if cardinality(t.eligibility)<>1 or t.analysis->'pay'<>p->'pay' then raise exception 'hourly range or export deduplication failed';end if;
 if exists(select from hs_worker23.validate_fields(d,p,'["Multiple compensation excerpts"]'))
 then raise exception 'ambiguous pay was returned';end if;
end $$;
