CREATE OR REPLACE FUNCTION public.atlas_h1b_summary()
 RETURNS TABLE(employer text, fy integer, approvals bigint, new_employment bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with reviewed(brand, petitioner) as (
    values
      ('Anduril Industries', 'ANDURIL INDUSTRIES INC'),
      ('Rocket Lab', 'ROCKET LAB USA INC'),
      ('Mach Industries', 'MACH INDUSTRIES INC'),
      ('Divergent Technologies', 'DIVERGENT TECHNOLOGIES, INC.'),
      ('CHAOS Industries', 'CHAOS INDUSTRIES INC'),
      ('Rivian and Volkswagen Group Technologies', 'RIVIAN AND VOLKSWAGEN GROUP TECHNOLOGIES LLC'),
      ('Rivian and Volkswagen Group Technologies', 'RIVIAN AND VW GROUP TECHNOLOGY LLC'),
      ('VeSync', 'VESYNC US CORPORATION'),
      ('CIM Group', 'CIM GROUP, LP'),
      ('SingerLewak', 'SINGERLEWAK LLP'),
      ('The Trade Desk', 'THE TRADE DESK INC'),
      ('Trace3', 'TRACE3 LLC'),
      ('Trace3', 'TRACE3, LLC'),
      ('ZipRecruiter', 'ZIPRECRUITER INC'),
      ('FIGS', 'FIGS INC'),
      ('CompassX Group', 'COMPASSX GROUP INC D/B/A COMPASSX CONSULTING'),
      ('CompassX Group', 'COMPASSX GROUP INC DBA COMPASSX CONSULTING'),
      ('Eggs Unlimited', 'EGGS UNLIMITED LLC'),
      ('Fluxergy', 'FLUXERGY INC'),
      ('MobilityWare', 'MOBILITYWARE INC'),
      ('NC America', 'NC AMERICA LLC'),
      ('TransGrid Energy', 'TRANSGRID ENERGY LLC'),
      ('Viant Technology', 'VIANT TECHNOLOGY LLC'),
      ('TAE Power Solutions', 'TAE POWER SOLUTIONS LLC'),
      ('Tripalink', 'TRIPALINK CORP'),
      ('Lightspark', 'LIGHTSPARK GROUP INC'),
      ('Naughty Dog', 'NAUGHTY DOG A LIMITED LIABILITY CO'),
      ('Naughty Dog', 'NAUGHTY DOG A LIMITED LIABILITY COMPANY'),
      ('OpenX', 'OPENX TECHNOLOGIES INC'),
      ('SpaceX', 'SPACE EXPLORATION TECHNOLOGIES CORP'),
      ('SpaceX', 'SPACE EXPLORATION TECHNOLOGIES COR'),
      ('Holthouse (HCVT)', 'HOLTHOUSE CARLIN & VAN TRIGT LLP'),
      ('FieldAI', 'FIELD AI INC'),
      ('Tenant Inc.', 'TENANT INC'),
      ('TCL North America', 'TTE TECHNOLOGY INC D B A TCL NORTH AMERICA'),
      ('MediaAlpha', 'QUOTELAB LLC DBA MEDIAALPHA'),
      ('Experian', 'EXPERIAN INFORMATION SOLUTIONS INC'),
      ('Red Bull', 'RED BULL NORTH AMERICA INC'),
      ('AXS', 'AXS GROUP LLC'),
      ('Saviynt', 'SAVIYNT INC')
  )
  select r.brand, h.fiscal_year, sum(h.total_approvals), sum(h.new_employment_approvals)
  from public.regional_h1b_history h
  join reviewed r on h.employer_name = r.petitioner
  where h.fiscal_year between 2024 and 2026
  group by r.brand, h.fiscal_year
  order by r.brand, h.fiscal_year desc
$function$;
revoke all on function public.atlas_h1b_summary() from public,anon;
grant execute on function public.atlas_h1b_summary() to authenticated;

-- Enable only the two previously pending boards whose full local detail checks passed.
update public.collector_sources set enabled=true,validation_status='verified'
where provider='smartrecruiters' and not enabled and validation_status='source_pending'
  and (employer_name,board_token) in (('Experian','Experian'),('Red Bull','RedBull'));

insert into public.collector_sources
(employer_name,company_website,industry,provider,board_token,board_url,enabled,validation_status,region_filter)
values
 ('AXS','https://www.axs.com','Ticketing','greenhouse','axs','https://job-boards.greenhouse.io/axs',true,'verified','oc_la'),
 ('Saviynt','https://saviynt.com','Identity security','lever','saviynt','https://jobs.lever.co/saviynt',true,'verified','oc_la'),
 ('Ingram Micro','https://www.ingrammicro.com','Technology distribution','workday','ingrammicro:wd5:IngramMicro','https://ingrammicro.wd5.myworkdayjobs.com/IngramMicro',false,'source_pending','oc_la')
on conflict(provider,board_token) do nothing;
