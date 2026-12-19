# Atlas 5.3 | Southern California early-career history

Run `python archive.py` with Python 3.10+ in a writable directory with archive.py, gather.py and names.json. The script downloads and caches public snapshots beside itself. No credentials, Ollama or database connection required. Run again to include the latest snapshot. Copy the three inputs to a fresh folder to rebuild the cache. Keep raw files and CSV exports out of Git. Review matches before reusing them.

Each June and December from 2022, plus the latest partial period, the sampler finds the last dev commit on or before the cutoff in [internships](https://github.com/SimplifyJobs/Summer2026-Internships) and [graduate roles](https://github.com/SimplifyJobs/New-Grad-Positions). sources.csv records the commit and file format. For each structured row, open https://github.com/SimplifyJobs/REPOSITORY/blob/COMMIT/.github/scripts/listings.json and look up archive_id. README-only mentions have line links in historical-mentions.csv. The date on these mentions is the snapshot date.

archive.csv uses the archive's UTC date_posted, which may differ from the employer's original publication date. The 17 city names and alias rules appear in archive.py. Multi-location jobs qualify once if any location matches. Repeat IDs, normalised links and matching employer/title/date/location combinations are collapsed. Reposts can survive and reused links can hide distinct jobs. Analyst means the title contains the word analyst.

Coverage changes between snapshots. Missing records are unknown. Counts measure archived ads, never hires. The archive is separate from current vacancies and excluded from forecast calibration. The website uses a reviewed, fixed 19 December 2026 sample. Re-running locally does not publish results.

Database deployment records in sql/ (movement, public, cron in that order) were applied to HydraStack. Do not replay on the existing database. The scheduled task summarises completed scans. It does not fetch boards or run local models.
