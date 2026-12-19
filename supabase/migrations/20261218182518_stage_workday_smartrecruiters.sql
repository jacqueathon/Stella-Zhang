-- Expand both provider checks together. Preserve the existing job feed and grants.
ALTER TABLE public.collector_sources
  DROP CONSTRAINT collector_sources_provider_check,
  ADD CONSTRAINT collector_sources_provider_check CHECK (provider IN
    ('greenhouse','lever','ashby','smartrecruiters','workday'));
ALTER TABLE public.job_source_records
  DROP CONSTRAINT job_source_records_provider_check,
  ADD CONSTRAINT job_source_records_provider_check CHECK (provider IN
    ('greenhouse','lever','ashby','employer_site','linkedin','indeed','licensed_aggregator','other','smartrecruiters','workday'));

CREATE OR REPLACE VIEW career_feed.listings WITH (security_barrier=true) AS
SELECT j.id, j.title, j.location, c.name AS employer,
  substring(lower(c.website) from '^https?://(?:www[.])?([a-z0-9.-]+)') AS domain,
  regexp_replace(j.source_url, '^http:', 'https:') AS url,
  j.first_seen_at AS discovered, j.last_seen_at AS observed
FROM public.jobs j JOIN public.companies c ON c.id = j.company_id
WHERE j.is_active AND j.last_seen_at IS NOT NULL AND j.title <> '' AND (
  j.source_url ~ '^https?://(boards[.]greenhouse[.]io|job-boards[.]greenhouse[.]io|jobs[.]lever[.]co|jobs[.]ashbyhq[.]com)/'
  OR j.source_url ~ '^https://jobs[.]smartrecruiters[.]com/[a-zA-Z0-9_-]+/[0-9]+(-[^/?#[:space:]]*)?$'
  OR j.source_url ~ '^https://[a-z0-9-]+[.]wd[0-9]+[.]myworkdayjobs[.]com/(en-US/)?[a-zA-Z0-9_-]+/job/[^?#[:space:]]+$'
);

-- Stage only. Old laptops do not understand these providers.
INSERT INTO public.collector_sources
  (employer_name,company_website,industry,provider,board_token,board_url,enabled,validation_status,region_filter)
VALUES
  ('Experian','https://www.experian.com','Data and analytics','smartrecruiters','Experian','https://jobs.smartrecruiters.com/Experian',false,'source_pending','oc_la'),
  ('Western Digital','https://www.westerndigital.com','Data storage','smartrecruiters','WesternDigital','https://jobs.smartrecruiters.com/WesternDigital',false,'source_pending','oc_la'),
  ('Red Bull','https://www.redbull.com','Consumer goods','smartrecruiters','RedBull','https://jobs.smartrecruiters.com/RedBull',false,'source_pending','oc_la'),
  ('AbbVie','https://www.abbvie.com','Pharmaceuticals','smartrecruiters','AbbVie','https://jobs.smartrecruiters.com/AbbVie',false,'source_pending','oc_la'),
  ('Broadcom','https://www.broadcom.com','Semiconductors','workday','broadcom:wd1:External_Career','https://broadcom.wd1.myworkdayjobs.com/External_Career',false,'source_pending','oc_la'),
  ('Edwards Lifesciences','https://www.edwards.com','Medical devices','workday','edwards:wd5:EdwardsCareers','https://edwards.wd5.myworkdayjobs.com/EdwardsCareers',false,'paused','oc_la')
ON CONFLICT (provider,board_token) DO NOTHING;
