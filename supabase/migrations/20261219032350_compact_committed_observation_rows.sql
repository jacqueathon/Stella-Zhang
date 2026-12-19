set local lock_timeout='3s';
cluster collector_history.observations using job_snapshots_pkey;
analyze collector_history.observations;
