-- Read-only. Export the packet column as a JSON array. No review links or sentiment.
with targets(n,employer,title) as (values
 (1,'The Trade Desk','Associate General Counsel, Product & Privacy'),
 (2,'Anduril Industries','Curriculum Developer'),
 (3,'DoorDash','Account Manager, Enterprise Ad Sales'),
 (4,'Figma','Account Executive, Enterprise'),
 (5,'Red Bull','Merchandiser (Full Time)'),
 (6,'Hadrian','Manager, Build Engineering'),
 (7,'Verkada','Channel Sales Manager, Los Angeles')
), cases as (
 select n, jsonb_build_object('employer',employer,'as_of',roster_date,'job',r->>'job',
 'title',title,'location',r->>'location',
 'description',regexp_replace(r->>'description','(https?://|www[.])[^[:space:]]+|[^[:space:]]+@[^[:space:]]+','[removed]','gi'),
 'functions',inputs->'functions','history',inputs#>'{history,observed_ads}',
 'results',(inputs#>'{results,source_note}')-'url',
 'organisation',(inputs#>'{organisation,source_note}')-'url',
 'products',(inputs#>'{products,source_note}')-'url',
 'peers',inputs->'peers','workforce',
 case when inputs#>>'{workforce,delta}' is not null then
 jsonb_build_object('scope',inputs#>>'{workforce,scope}','global',true,
 'observations',(select jsonb_agg(v-'url' order by v->>'as_of')
 from jsonb_array_elements(inputs#>'{workforce,observations}') v)) end) packet
 from z2_evidence.packs join targets using(employer)
 cross join lateral (select r from jsonb_array_elements(inputs->'roles') as a(r)
 where trim(r->>'title')=title order by (r->>'location' ~* 'Los Angeles|Santa Ana|Irvine') desc,
 r->>'job' limit 1) chosen
 where captured='2026-12-27 02:19:36.612285+00'
)
select packet from cases order by n;
