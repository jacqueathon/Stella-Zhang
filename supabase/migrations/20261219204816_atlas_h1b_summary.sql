-- Only reviewed brand / petitioner pairs. Do not match by prefix or infer visa eligibility.
-- The raw snapshots and annual history remain service-only.
create function public.atlas_h1b_summary()
returns table (employer text, fy integer, approvals bigint, new_employment bigint)
language sql stable security definer set search_path = ''
as $$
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
      ('Tenant Inc.', 'TENANT INC')
  )
  select r.brand, h.fiscal_year, sum(h.total_approvals), sum(h.new_employment_approvals)
  from public.regional_h1b_history h
  join reviewed r on h.employer_name = r.petitioner
  where h.fiscal_year between 2024 and 2026
  group by r.brand, h.fiscal_year
  order by r.brand, h.fiscal_year desc
$$;
revoke all on function public.atlas_h1b_summary() from public, anon, authenticated;
grant execute on function public.atlas_h1b_summary() to authenticated;
