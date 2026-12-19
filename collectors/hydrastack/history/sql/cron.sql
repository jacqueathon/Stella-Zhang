create extension if not exists pg_cron;
select cron.schedule('atlas-job-movement-53','12,42 * * * *','select atlas_metrics.refresh_counts()');
