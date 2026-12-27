# Phase 14 historical evidence review

Owner: Shaun. Branch xzacutionar/historical-evidence-audit. Base 23870bc902699ea22f79d6325e4c954ce271e9c5.

These tools run manually in a private working directory outside the checkout. They have no write path to Supabase, workers, forecasting or schedules. Keep all exports, source files and derived results private. Only use datasets you have permission to access.

## Reproduce

1. Set H to the absolute path of collectors/hydrastack/history. Use Python 3.11 with pyarrow. Run review_inputs.sql with authorised read access and save each returned JSON value directly under the specified filename. Copy review_cities.json as cities.json. The city list is a snapshot, so review it before later runs.
2. Place the Luke Barousse data_jobs default train parquet export (part 0) in luke.parquet. Use the single-file Kaggle arshkon/linkedin-job-postings version 13 downloads of postings.csv and companies/companies.csv as full.zip and companies.zip. Check source hashes before interpreting results. If a source changes, investigate the revision separately.
3. Download the [Department of Labor disclosure files](https://www.dol.gov/agencies/eta/foreign-labor/performance) for PERM FY2022 through FY2026 Q4 including both FY2024 formats. Keep original workbook names. Use a clean directory to avoid mixing previous extracts.

```sh
python "$H/review_gaps.py" . > audit.json &&
python "$H/perm_context.py" PERM*.xlsx &&
python "$H/compare_recruitment.py" audit.json gaps.json PERM*.xlsx.json > compared.json
```

Run offline checks from the code directory with `python -m unittest test_review_gaps`. Six tests passed. The review was also exercised against the historical source files and six workbooks. Remove temporary workbooks after review.

## Interpretation

Review direct employer and recruitment platform links first. Exclude remote and truncated leads from local evidence. Multiple signals may reflect reposts. A recruitment start in the same city and quarter supports further investigation only. It cannot establish a particular job, original publication date or vacancy count. Check the exact employer entity and source before any promotion. Record release dates separately so later filings cannot leak into earlier backtests. No promotion is automated. To stop, exit the local process. No service rollback is needed.
