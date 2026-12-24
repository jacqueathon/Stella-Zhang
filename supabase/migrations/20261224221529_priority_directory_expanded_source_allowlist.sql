SET LOCAL lock_timeout = '5s';
-- Preserve historical sources, expand only to audited public leadership pages.
ALTER TABLE public.priority_directory ADD CONSTRAINT priority_directory_source_url_expanded_check CHECK (source_url ~ '^https://(www[.]edwards[.]com|www[.]ingrammicro[.]com|ics[.]uci[.]edu|merage[.]uci[.]edu|sites[.]uci[.]edu|infosec-conferences[.]com|www[.]socialmediaexaminer[.]com)/[^?#]*$' OR source_url IN (
  'https://www.edwards.com/about-us/our-leaders',
  'https://www.ingrammicro.com/en-us/company/about-us/leadership-team.html',
  'https://www.ingrammicro.com/en-us/company/about-us/leadership-team',
  'https://www.ingrammicro.com/en-us/company/overview.html',
  'https://uci.edu/about/leadership.php',
  'https://merage.uci.edu/why-merage/senior-leadership.html',
  'https://www.experianplc.com/about-us/board-and-senior-management',
  'https://www.capitalgroup.com/about-us/our-people.html',
  'https://www.ttm.com/en/about-ttm/corporate-structure',
  'https://www.hyundaicapitalamerica.com/OurCompany/Leadership.html',
  'https://rivian.com/our-company',
  'https://www.alteryx.com/about-us/leadership',
  'https://www.masimo.com/company/about',
  'https://investors.itt.com/governance',
  'https://www.westerndigital.com/en-gb/company/leadership',
  'https://www.caloptima.org/ar-eg/about-us/board-and-leadership/executive-management',
  'https://www.pacificlife.com/home/about/leadership.html',
  'https://www.pimco.com/us/en/about-us/experts',
  'https://ir.chipotle.com/management',
  'https://www.roberthalf.com/us/en/about/leadership'
)) NOT VALID;
ALTER TABLE public.priority_directory VALIDATE CONSTRAINT priority_directory_source_url_expanded_check;
ALTER TABLE public.priority_directory DROP CONSTRAINT priority_directory_source_url_check;
