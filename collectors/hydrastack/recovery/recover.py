"""A single mid-month snapshot per run. Never run remote code."""
import datetime as dt
from email.utils import parsedate_to_datetime
from http.client import IncompleteRead
import json
import os
from pathlib import Path
import re
import sys
import time
from urllib.error import HTTPError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, build_opener, HTTPRedirectHandler
from uuid import UUID

REPOS = {'New-Grad-Positions': 'repos/SimplifyJobs/New-Grad-Positions',
         'Summer2026-Internships': 'repositories/266417772'}
PATH = '.github/scripts/listings.json'
HOST = 'https://ifjnbaphheuhunpvyqvk.supabase.co'


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def rpc(name, payload):
    key = os.environ['SUPABASE_SECRET_KEY']
    if os.environ['SUPABASE_URL'].rstrip('/') != HOST or not key:
        raise ValueError('configuration')
    headers = {'Content-Type': 'application/json', 'apikey': key}
    if key.startswith('eyJ'):
        headers['Authorization'] = 'Bearer ' + key
    request = Request(HOST + '/rest/v1/rpc/hs_recovery_' + name + '_v1',
                      json.dumps(payload).encode(), headers)
    with build_opener(NoRedirect).open(request, timeout=45) as response:
        return json.load(response)


def read_public(path):
    request = Request('https://api.github.com/' + path, headers={
        'Accept': 'application/vnd.github.raw+json', 'User-Agent': 'HydraStack-history'})
    with build_opener(NoRedirect).open(request, timeout=50) as response:
        body = response.read(48_000_001)
        if len(body) > 48_000_000:
            raise ValueError('size')
        return json.loads(body)


def github(path):
    """Retry an individual public read only. Never replay a database call."""
    step = 'revision' if '/commits?' in path else 'snapshot'
    for attempt in range(3):
        wait = 2 ** (attempt + 1)
        try:
            return read_public(path)
        except HTTPError as exc:
            exc.close()
            if exc.code not in (408, 500, 502, 503, 504) or attempt == 2:
                print(f'{step} HTTP {exc.code} after {attempt + 1} attempt(s)')
                raise
            retry = exc.headers.get('Retry-After') if exc.headers else None
            if retry:
                try:
                    seconds = int(retry) if retry.isdecimal() else (
                        parsedate_to_datetime(retry) - dt.datetime.now(dt.timezone.utc)
                    ).total_seconds()
                except (ValueError, TypeError, OverflowError):
                    raise exc
                if seconds > 12:
                    # Leave long waits to the existing scheduled recovery policy.
                    raise
                wait = max(wait, seconds)
        except (OSError, IncompleteRead):
            if attempt == 2:
                print(f'{step} transport failed after 3 attempts')
                raise
        print(f'::warning::Temporary {step} failure. Retrying in {wait:.1f}s.')
        time.sleep(wait)


def extract(data, targets, quarter, observed):
    aliases = {a for values in targets.values() for a in values}
    if not isinstance(data, list) or not data or not all(isinstance(x, dict) for x in data):
        raise ValueError('schema')
    rows = []
    valid = 0
    for item in data:
        try:
            company = item['company_name'].strip()
            if type(item['date_posted']) is not int or not isinstance(item['locations'], list):
                continue
            day = dt.datetime.fromtimestamp(item['date_posted'], dt.timezone.utc).date().isoformat()
            title = item['title'].strip()
            native = str(UUID(item['id']))
            url = urlsplit(item['url'])
            if url.scheme != 'https' or not url.hostname or url.username or len(url.path) < 2:
                continue
            valid += 1
            if not quarter <= day <= observed or re.sub('[^a-z0-9]', '', company.lower()) not in aliases:
                continue
            locations = [v.strip() for v in item['locations'] if isinstance(v, str) and v.strip()]
            if locations and len(title) >= 3:
                rows.append(dict(id=native, company=company, title=title, locations=locations,
                                 reported=day, url='https://' + url.hostname + url.path))
        except (KeyError, ValueError, TypeError, AttributeError, OverflowError, OSError):
            continue
    if valid < len(data) * 0.5 or len(rows) > 2000:
        raise ValueError('schema')
    return rows


def snapshot(plan, get=github):
    slot = plan['slot']
    base = REPOS[slot['provider']]
    cutoff = slot['cutoff']
    result = dict(provider=slot['provider'], cutoff=cutoff)
    try:
        # Bound GitHub history traversal to the same 31-day acceptance window.
        since = dt.date.fromisoformat(cutoff) - dt.timedelta(days=31)
        commits = get(base + '/commits?' + urlencode(dict(
            path=PATH, since=since.isoformat() + 'T00:00:00Z',
            until=cutoff + 'T23:59:59Z', per_page=1)))
        if not commits:
            return dict(result, error='unavailable')
        rev = commits[0]['sha']
        stamp = commits[0]['commit']['committer']['date'][:10]
        age = (dt.date.fromisoformat(cutoff) - dt.date.fromisoformat(stamp)).days
        if not re.fullmatch('[0-9a-f]{40}', rev) or not 0 <= age <= 31:
            return dict(result, error='unavailable')
        data = get(base + '/contents/' + PATH + '?ref=' + rev)
        rows = extract(data, plan['targets'], slot['q'], stamp)
        return dict(result, revision=rev, observed=stamp, rows=rows)
    except HTTPError as exc:
        exc.close()
        return dict(result, error='throttled' if exc.code in (403, 429) else 'download')
    except (OSError, IncompleteRead):
        return dict(result, error='download')
    except (ValueError, KeyError, TypeError, IndexError, AttributeError):
        return dict(result, error='schema')


def main(mode):
    plan = Path('plan.json')
    output = Path('batch.json')
    if mode == 'plan':
        result = rpc('plan', {})
        if not result['capacity']:
            sys.exit('Storage guard reached. Review database capacity.')
        plan.write_text(json.dumps(result))
        print('Target', result['slot'] or 'No eligible snapshot. Check coverage and retry history.')
    elif mode == 'fetch':
        if os.environ.get('SUPABASE_SECRET_KEY') or os.environ.get('SUPABASE_URL'):
            sys.exit('Public recovery must run without database credentials.')
        inputs = json.loads(plan.read_text())
        result = snapshot(inputs) if inputs['slot'] else {}
        output.write_text(json.dumps(result))
        if 'error' in result:
            print('Recovery incomplete:', result['error'])
        elif result:
            print('Verified snapshot', result['observed'], result['revision'][:12])
        else:
            print('Recovery idle. No eligible snapshot.')
        print('Candidates before local checks', len(result.get('rows', [])))
    elif mode in ('save', 'preview'):
        result = json.loads(output.read_text())
        if result and mode == 'save':
            print('New archive IDs', rpc('append', {'batch': result}))
        if 'error' in result:
            sys.exit('Snapshot failed: ' + result['error'])
    else:
        sys.exit('Unknown operation')


if __name__ == '__main__':
    try:
        main(sys.argv[1])
    except Exception:
        sys.exit('Recovery stopped. Verify configuration, RPC access and source format.')
