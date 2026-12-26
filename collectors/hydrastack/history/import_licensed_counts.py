"""Approved Lightcast aggregate export only. Default is offline validation."""
import argparse
import csv
import datetime as dt
import os
import re
from pathlib import Path

def quarter_start(d):
    return d.replace(day=1, month=1+3*((d.month-1)//3))


def validated(path):
    expected = ['employer', 'quarter_start', 'postings', 'scope', 'export_ref']
    with path.open(encoding='utf-8-sig', newline='') as src:
        reader = csv.DictReader(src)
        monthly = reader.fieldnames == ['employer','month_start',*expected[2:]]
        if monthly:
            expected[1] = 'month_start'
        groups = {}
        if reader.fieldnames != expected:
            raise ValueError('Supply only ' + ', '.join(expected))
        seen = set()
        for row in reader:
            if None in row or not all((value or '').strip() for value in row.values()):
                raise ValueError('Missing or extra field')
            employer, quarter, count, scope, ref = [row[k].strip() for k in expected]
            date = dt.date.fromisoformat(quarter)
            if (date.isoformat() != quarter or date.day != 1 or
                not dt.date(2022,1,1) <= date < quarter_start(dt.date.today()) or
                (not monthly and date != quarter_start(date))):
                raise ValueError('Invalid quarter')
            if not re.fullmatch('[0-9]{1,9}',count) or len(scope)>160 or len(scope)<2 or len(ref)>150:
                raise ValueError('Invalid count, scope or reference')
            key = employer, date, scope, ref
            if key in seen:
                raise ValueError('Duplicate aggregate')
            seen.add(key)
            q = employer, quarter_start(date), scope, ref
            groups.setdefault(q, []).append(int(count))
        for (employer, date, scope, ref), values in groups.items():
            if len(values) != (3 if monthly else 1) or sum(values) > 2147483647:
                raise ValueError('Incomplete or overflowing quarter')
            yield employer, date, sum(values), scope, ref


def resolve(rows, roster):
    names = {}
    normal = lambda x: ' '.join(x.casefold().split())
    for name in roster:
        names.setdefault(normal(name), set()).add(name)
    result, seen = [], set()
    for employer, date, count, scope, ref in rows:
        matches = names.get(normal(employer), set())
        if len(matches) != 1:
            raise ValueError(f'Unknown or ambiguous employer {employer!r}')
        name = next(iter(matches))
        key = name, date, scope, ref
        if key in seen:
            raise ValueError('Duplicate after matching')
        seen.add(key)
        result.append((name, date, count, scope, ref))
    return result


def store(cur, rows, write):
    cur.execute("set local lock_timeout='1s'")
    cur.execute("select employer from hs_vault.current_employers")
    rows = resolve(rows, [name for name, in cur.fetchall()])
    if not write:
        return len(rows)
    cur.execute("""insert into hs_vault.licensed_employers
        select employer from hs_vault.current_employers on conflict do nothing""")
    added = 0
    for name, date, count, scope, ref in rows:
        key = name, date, scope, ref
        cur.execute("""insert into hs_vault.licensed_counts
            (employer,quarter_start,scope,export_ref,postings)
            values (%s,%s,%s,%s,%s) on conflict do nothing""", (*key,count))
        if cur.rowcount:
            added += 1
        else:
            cur.execute("""select postings from hs_vault.licensed_counts
                where (employer,quarter_start,scope,export_ref)=(%s,%s,%s,%s)""", key)
            if cur.fetchone() != (count,):
                raise ValueError('Changed count requires a new export reference')
    return added


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('file', type=Path)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--approved-import',action='store_true')
    mode.add_argument('--check-roster',action='store_true')
    args = parser.parse_args()
    rows = list(validated(args.file))
    if not rows:
        raise ValueError('Empty export')
    print('Validated rows',len(rows))
    if args.approved_import or args.check_roster:
        import psycopg
        with psycopg.connect(os.environ['HS_VAULT_DSN']) as db:
            with db.cursor() as cur:
                if args.check_roster:
                    cur.execute('set transaction read only')
                n = store(cur, rows, args.approved_import)
        print('Inserted rows' if args.approved_import else 'Matched rows', n)


if __name__ == '__main__':
    main()
