"""Offline import of permitted JobSpy posting exports. Never merge with employee feedback."""
import argparse
import csv
import hashlib
import json
from pathlib import Path
import re


def posting(row):
    fields = ('site', 'company', 'title', 'location', 'date_posted', 'description')
    data = {k: (row.get(k) or '').strip() for k in fields}
    if not all(data[k] for k in ('site', 'company', 'title','description')):
        raise ValueError('Incomplete posting')
    for k,v in data.items():
        data[k] = re.sub(r'https?://\S+|www\.\S+|\S+@\S+', '[removed]', v, flags=re.I)
    return dict(data, kind='job_ad', digest=hashlib.sha256(json.dumps(data,sort_keys=True).encode()).hexdigest())


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('export', type=Path)
    parser.add_argument('destination', type=Path)
    args = parser.parse_args()
    with args.export.open(encoding='utf-8-sig',newline='') as source:
        rows = [posting(r) for r in csv.DictReader(source)]
    with args.destination.open('x',encoding='utf-8') as out:
        json.dump(list({r['digest']: r for r in rows}.values()), out, ensure_ascii=False)
