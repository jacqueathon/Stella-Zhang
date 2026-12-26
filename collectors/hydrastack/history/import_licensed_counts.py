"""Approved Lightcast aggregate export only. Default is offline validation."""
import argparse
import csv
import datetime as dt
import os
import re
from pathlib import Path

def validated(path):
    expected = ['employer', 'quarter_start', 'postings', 'scope', 'export_ref']
    with path.open(encoding='utf-8-sig', newline='') as src:
        reader = csv.DictReader(src)
        if reader.fieldnames != expected:
            raise ValueError('Supply only ' + ', '.join(expected))
        seen = set()
        for row in reader:
            if None in row or not all((value or '').strip() for value in row.values()):
                raise ValueError('Missing or extra field')
            employer, quarter, count, scope, ref = [row[k].strip() for k in expected]
            date = dt.date.fromisoformat(quarter)
            if not dt.date(2022,1,1) <= date <= dt.date.today() or date.month not in (1,4,7,10) or date.day != 1:
                raise ValueError('Invalid quarter')
            if not re.fullmatch('[0-9]{1,9}',count) or len(scope)>160 or len(scope)<2 or len(ref)>150:
                raise ValueError('Invalid count, scope or reference')
            key = employer, date, scope, ref
            if key in seen:
                raise ValueError('Duplicate aggregate')
            seen.add(key)
            yield employer, date, int(count), scope, ref

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('file', type=Path)
    parser.add_argument('--approved-import',action='store_true')
    args = parser.parse_args()
    rows = list(validated(args.file))
    if not rows:
        raise ValueError('Empty export')
    print('Validated rows',len(rows))
    if args.approved_import:
        import psycopg
        with psycopg.connect(os.environ['HS_VAULT_DSN']) as db:
            with db.cursor() as cur:
                cur.execute("set local lock_timeout='1s'")
                cur.executemany("""insert into hs_vault.licensed_counts
                    (employer,quarter_start,postings,scope,export_ref)
                    values (%s,%s,%s,%s,%s) on conflict do nothing""",rows)
                print('Inserted rows',cur.rowcount)

if __name__=='__main__':
    main()
