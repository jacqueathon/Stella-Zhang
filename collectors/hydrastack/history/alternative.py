"""Prepare private evidence from operator-downloaded, pinned research files."""
import csv
import datetime as dt
import hashlib
import io
import json
from pathlib import Path
import re
import sys
import zipfile

DATA = 'lukebarousse/data_jobs'
KAG = 'arshkon/linkedin-job-postings'
COLUMNS = ['company_name', 'job_location', 'job_posted_date', 'job_title',
           'job_country', 'job_work_from_home']


def normal(value):
    return re.sub('[^a-z0-9]', '', value.lower())


def prepare(source, rows, targets):
    aliases = {}
    for name, keys in targets.items():
        for key in keys:
            if aliases.setdefault(key, name) != name:
                raise ValueError('Conflicting employer aliases')
    records = {}
    for row in rows:
        label = (row['company_name'] or '').strip()
        employer = aliases.get(normal(label))
        if not employer:
            continue
        if source == DATA:
            if row['job_country'] != 'United States' or str(row['job_work_from_home']).lower() != 'false':
                continue
            title, city = row['job_title'], row['job_location']
            date = dt.datetime.fromisoformat(str(row['job_posted_date'])).date()
            if date.year != 2023:
                continue
            external = None
        elif source == KAG:
            if row['remote_allowed'] in ('1', '1.0', 'True'):
                continue
            title, city = row['title'], row['location']
            external = row['job_id']
            if not re.fullmatch(r'[0-9]{6,15}', external):
                continue
            if not re.fullmatch(r'https://www\.linkedin\.com/jobs/view/'+external+r'/?(?:\?.*)?', row['job_posting_url']):
                continue
            if not re.fullmatch(r'\d{13}(?:\.0)?', row['original_listed_time']):
                continue
            date = dt.datetime.fromtimestamp(int(row['original_listed_time'][:13])/1000,dt.timezone.utc).date()
            if not dt.date(2023,1,1) <= date <= dt.date(2024,8,19):
                continue
        else:
            raise ValueError('Unexpected source')
        if not city or not re.fullmatch(r'[^,;]+, (?:CA|California)',city.strip(),re.I):
            continue
        if not title or len(normal(title)) < 3:
            continue
        # Approximate duplicate rule for rows that lack an employer posting ID.
        key = external or hashlib.sha256('|'.join([employer, date.isoformat(),
            normal(city),normal(title)]).encode()).hexdigest()
        fact = dict(company=label, place=city.strip(), day=date.isoformat(), identity=key)
        if key in records and records[key] != fact and external:
            raise ValueError('Conflicting source identity')
        records[key] = fact
    return sorted(records.values(),key=lambda x:x['identity'])


def stream(source, path):
    if source == DATA:
        if path.suffix == '.parquet':
            import pyarrow.parquet as pq
            for batch in pq.ParquetFile(path).iter_batches(columns=COLUMNS, batch_size=10000):
                yield from batch.to_pylist()
        else:
            with path.open(encoding='utf-8-sig',newline='') as data:
                yield from csv.DictReader(data)
    elif source == KAG:
        with zipfile.ZipFile(path) as archive, archive.open('postings.csv') as raw:
            if archive.getinfo('postings.csv').file_size > 600000000:
                raise ValueError('Unexpected expansion')
            yield from csv.DictReader(io.TextIOWrapper(raw,encoding='utf-8-sig',newline=''))
    else:
        raise ValueError('Unrecognised dataset')


if __name__ == '__main__':
    source, file, registry = sys.argv[1:]
    path = Path(file)
    with path.open('rb') as f:
        digest = hashlib.file_digest(f,'sha256').hexdigest()
    targets = json.loads(Path(registry).read_text())['targets']
    rows = prepare(source,stream(source,path),targets)
    if not rows:
        raise ValueError('No candidates')
    print(json.dumps(dict(source=source,digest=digest,rows=rows)))
