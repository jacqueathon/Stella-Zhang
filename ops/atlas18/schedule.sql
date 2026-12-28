-- Install only after acceptance. No existing jobs are replaced.
do $$
begin
 if exists(select from cron.job where jobname='atlas18-private-refresh') then
  raise exception 'Schedule already exists';
 end if;
 perform cron.schedule('atlas18-private-refresh','39 * * * *',
  $cmd$set local statement_timeout='15s';
  set local lock_timeout='750ms';
  select atlas18.refresh(180,extract(hour from now() at time zone 'UTC')::int % 4=0);$cmd$);
end $$;
