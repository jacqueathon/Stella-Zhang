-- Retain original holds. Version only affected descriptions, not unrelated records.
set local lock_timeout='750ms';
create or replace function atlas18.parse(raw text) returns jsonb language plpgsql immutable
set search_path=pg_catalog as $$
declare b text; skills text[];
begin
 if raw is null or length(raw)>100000 then return '{"state":"hold"}'; end if;
 b:=z2_v95.clean(raw);
 if b is null or length(b)<150 or replace(lower(b),'system prompt tuning','') ~* 'ignore (all|previous) instructions|system prompt|</?(script|iframe)' then
  return '{"state":"hold"}';
 end if;
 select array_agg(distinct lower(m[1]) order by lower(m[1])) into skills
 from regexp_matches(b,'\m(SQL|Python|RStudio|Power BI|Tableau|Excel|JavaScript|TypeScript|Java|Snowflake|Databricks|AWS|Azure|Salesforce|SAP|Looker|Figma|Kubernetes|TensorFlow|PyTorch|Google Analytics|React|Spark|dbt)\M','gi') m;
 return jsonb_strip_nulls(jsonb_build_object('state','parsed','characters',length(b),
 'pay_mention',atlas18.quote_line(b,'(?:\$|USD *)[0-9]+(?:[,.][0-9]+)?(?:[kK]| *[-–]| *to | */| *per | *an | *a |[,.][0-9]+)'),
 'experience_mention',atlas18.quote_line(b,'[0-9]{1,2}(?:\+| *[-–] *[0-9]{1,2})? years?.{0,35}experience|experience.{0,24}[0-9]{1,2}\+? years?'),
 'education_mention',atlas18.quote_line(b,'\m(?:bachelor|master|doctorate|Ph\.?D|degree|diploma|equivalent experience)\M'),
 'sponsorship_mention',atlas18.quote_line(b,'(?:visa|immigration|employment|work|H-?1B).{0,45}sponsor|sponsor.{0,45}(?:visa|immigration|employment|work|H-?1B)|\mH-?1B\M'),
 'authorisation_mention',atlas18.quote_line(b,'authori[sz](?:ed to work|ation to work)|work authori[sz]ation|eligible to work'),
 'duty_mention',atlas18.quote_line(b,'\m(?:you will|responsible for|develop|design|analyse|analyze|manage|build|support|maintain|coordinate)\M [a-z]'),
 'skill_mentions',skills));
exception when data_exception then return '{"state":"hold"}';
end $$;
create or replace view atlas18.live with (security_invoker=true) as
 select j.*,encode(sha256(convert_to(jsonb_build_array(case when description ilike '%system prompt tuning%' then 'v1.1' else 'v1' end,revision,title,location,url)::text,'UTF8')),'hex') fingerprint
 from z2_v95.jobs j;


revoke all on all functions in schema atlas18 from public,anon,authenticated,service_role;

