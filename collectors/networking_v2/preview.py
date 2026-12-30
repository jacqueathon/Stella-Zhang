"""A separate, review-only archive. No database client, credentials or model calls."""
from collections import defaultdict
from datetime import date, datetime, timezone
import argparse
import json
from pathlib import Path
import re
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'directory'))
from profile_links import canonical
sys.path.pop(0)
from fetch_pages import allowed_event, public_pages
from extract import extract_events, window_start

FIELDS = {'name': 100, 'company': 140, 'title': 150, 'topic': 180}
CONTACT = re.compile(r'@|https?://|www\.|\d[\d ().+-]{7,}\d|[\x00-\x1f\x7f<>]', re.I)
MAX_ROWS = 400


def checked_row(item, today):
    source = item.get('source_url')
    if not isinstance(source, str) or not allowed_event(source):
        raise ValueError('Invalid programme')
    row = {}
    for field, limit in FIELDS.items():
        value = item.get(field)
        if not isinstance(value, str) or CONTACT.search(value):
            raise ValueError('Invalid public text')
        value = ' '.join(value.strip().split())
        if not 2 <= len(value) <= limit:
            raise ValueError('Unexpected field length')
        row[field] = value
    if len(row['name'].split()) < 2 or not all(c.isalpha() or c in " ’'-." for c in row['name']):
        raise ValueError('Expected a full professional name')
    event, checked = (date.fromisoformat(item[k]) for k in ('event_date', 'checked_on'))
    if not window_start(today) <= event < today or not event <= checked <= today:
        raise ValueError('Outside the archive window')
    if 'merage.uci.edu' in source:
        stamp = re.search(r'(?<!\d)(\d{6})\.html$', source)
        if (f'/events/{event:%Y/%m}/' not in source or
                stamp and stamp[1] != event.strftime('%m%d%y')):
            raise ValueError('Programme date disagrees with URL')
    row.update(event_date=event.isoformat(), checked_on=checked.isoformat(),
               source_url=source, linkedin_url=canonical(item.get('linkedin_url')))
    return row


def consolidate(rows):
    """Keep one complete attribution per name + organisation. Never splice pages."""
    people, links, owners = {}, defaultdict(set), defaultdict(set)
    for row in rows:
        identity = (row['name'].casefold(), row['company'].casefold())
        if row['linkedin_url']:
            key = row['linkedin_url'].casefold()
            links[identity].add(key)
            owners[key].add(identity)
        # Prefer the latest role even when only an older one had a profile.
        def order(r):
            return r['event_date'], bool(r['linkedin_url']), r['source_url'], r['title']
        if identity not in people or order(row) > order(people[identity]):
            people[identity] = dict(row)
        if len(people) > MAX_ROWS:
            raise ValueError('Review batch exceeds limit')
    for identity, row in people.items():
        url = row['linkedin_url']
        if url and (len(links[identity]) > 1 or len(owners[url.casefold()]) > 1):
            row['linkedin_url'] = None
    return sorted(people.values(), key=lambda r: (r['event_date'], r['name'], r['company']), reverse=True)


def sources():
    urls = json.loads((HERE / 'sources.json').read_text(encoding='utf-8'))
    if not urls or len(set(urls)) != len(urls) or not all(map(allowed_event, urls)):
        raise ValueError('Invalid seed programmes')
    return urls


def reviewed(data, today):
    if not isinstance(data, list) or len(data) > MAX_ROWS:
        raise ValueError('Invalid reviewed batch')
    rows = []
    for item in data:
        if not isinstance(item, dict) or set(item) != set(FIELDS) | {'event_date', 'source_url', 'checked_on', 'linkedin_url'}:
            raise ValueError('Unexpected review fields')
        row = checked_row(item, today)
        if row['linkedin_url'] != item['linkedin_url']:
            raise ValueError('Review profile URL')
        rows.append(row)
    batch = consolidate(rows)
    if len(batch) != len(rows) or sum(bool(r['linkedin_url']) for r in batch) != sum(bool(r['linkedin_url']) for r in rows):
        raise ValueError('Conflicting reviewed profiles')
    return batch


def candidates(pages, today):
    rows, errors, count = [], 0, 0
    for url, body in pages:
        if not allowed_event(url):
            continue
        count += 1
        try:
            for item in extract_events(body, url, today)[:35]:
                try:
                    rows.append(checked_row({**item, 'source_url': url, 'checked_on': today.isoformat()}, today))
                except (KeyError, ValueError, TypeError):
                    errors += 1
        except (ValueError, TypeError, RecursionError):
            errors += 1
    print(f'Programme pages read: {count}. Rejected rows or pages: {errors}.', file=sys.stderr)
    if not count:
        raise RuntimeError('No approved programmes were readable. Reviewed data is unchanged.')
    if not rows:
        print('::warning::No qualifying past speakers. Reviewed data is unchanged.', file=sys.stderr)
    return consolidate(rows)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--fetch', action='store_true', help='Preview only. Fetch approved public pages.')
    mode.add_argument('--reviewed', type=Path, help='Check a private JSON file reviewed against each source.')
    parser.add_argument('--seed-sql', action='store_true', help='Print SQL for --reviewed only. Never executed here.')
    parser.add_argument('--output', type=Path, help='Create a new local review file. Never overwrite a file.')
    args = parser.parse_args()
    today = datetime.now(timezone.utc).date()
    if args.seed_sql and not args.reviewed:
        parser.error('SQL requires a separately reviewed input')
    if args.fetch:
        rows = candidates(public_pages(sources(), today), today)
    elif args.reviewed:
        rows = reviewed(json.loads(args.reviewed.read_text(encoding='utf-8')), today)
    else:
        print(f'{len(sources())} approved seed programmes. Offline. No collection or publication.')
        return
    payload = json.dumps(rows, ensure_ascii=False, indent=2)
    if args.seed_sql:
        if args.output or '$people$' in payload or not rows:
            parser.error('Invalid seed export')
        print('insert into public.networking_discovery_events (name, company, title, topic, event_date, checked_on, source_url, linkedin_url)')
        print('select name, company, title, topic, event_date, checked_on, source_url, linkedin_url')
        print('from jsonb_to_recordset($people$' + payload + '$people$::jsonb)')
        print('as r(name text, company text, title text, topic text, event_date date, checked_on date, source_url text, linkedin_url text)')
        print('on conflict (source_url, name, company) do nothing;')
        return
    if args.output:
        if HERE.parents[1] in args.output.resolve().parents:
            parser.error('Keep review files outside this repository')
        with args.output.open('x', encoding='utf-8') as out:
            out.write(payload + '\n')
    direct = sum(bool(r['linkedin_url']) for r in rows)
    print('Unreviewed preview' if args.fetch else 'Reviewed sample', file=sys.stderr)
    print(f'{len(rows)} contacts across {len(set(r["source_url"] for r in rows))} programmes. '
          f'{direct} direct LinkedIn links. {len(rows)-direct} search only.')


if __name__ == '__main__':
    main()
