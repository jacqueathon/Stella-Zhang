"""Hydra Intel 2.0. No database credentials in this process."""
import datetime as dt
from email.utils import parsedate_to_datetime
from http.client import IncompleteRead
import json
import math
import os
import re
import time
import urllib.error
import urllib.request
from pathlib import Path

TAGS = {
    'revenue': ['RevenueFromContractWithCustomerExcludingAssessedTax', 'Revenues', 'SalesRevenueNet'],
    'operating_income': ['OperatingIncomeLoss'],
    'net_income': ['NetIncomeLoss'],
    'rd': ['ResearchAndDevelopmentExpense'],
}
ISSUERS = json.loads(Path(__file__).with_name('issuers.json').read_text())


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def quarters(data, cik):
    if int(data['cik']) != cik:
        raise ValueError('issuer mismatch')
    gaap = data['facts'].get('us-gaap', {})
    periods = {}
    for metric, tags in TAGS.items():
        for rank, tag in enumerate(tags):
            for row in gaap.get(tag, {}).get('units', {}).get('USD', []):
                if row.get('form') not in ('10-Q', '10-Q/A', '10-K', '10-K/A'):
                    continue
                try:
                    start, end, filed = [dt.date.fromisoformat(row[k]) for k in ('start', 'end', 'filed')]
                    value, acc = row['val'], row['accn']
                    if not (80 <= (end-start).days + 1 <= 100 and end <= filed <= dt.date.today()):
                        continue
                    if type(value) not in (float, int) or not abs(value) < 10**16:
                        continue
                    if not re.fullmatch(r'\d{10}-\d{2}-\d{6}', acc):
                        continue
                except (KeyError, ValueError, TypeError):
                    continue
                fields = periods.setdefault((end, start), {})
                key = (filed, -rank, acc)
                if metric not in fields or fields[metric][0] < key:
                    fields[metric] = (key, dict(usd=value, tag=tag, filed=str(filed), accession=acc))
    result = []
    for end, start in sorted(periods, reverse=True):
        if result and (dt.date.fromisoformat(result[-1]['start']) - end).days <= 0:
            continue
        result.append(dict(start=str(start), end=str(end),
                           metrics={k: v[1] for k, v in periods[end, start].items()}))
        if len(result) == 6:
            break
    return result


def retry_after(value):
    """Parse either RFC 9110 form. Invalid hints stop this run conservatively."""
    if value is None:
        return 0
    try:
        value = value.strip()
        if re.fullmatch(r'[0-9]{1,10}', value):
            return int(value)
        when = parsedate_to_datetime(value)
        if when.tzinfo is None:
            when = when.replace(tzinfo=dt.timezone.utc)
        return max(0, math.ceil(when.timestamp() - time.time()))
    except (ValueError, TypeError, OverflowError, OSError, AttributeError):
        return None


def collect():
    opener = urllib.request.build_opener(NoRedirect())
    contact = os.environ['SEC_CONTACT']
    if not re.fullmatch(r'[\w.+-]+@[\w.-]+', contact):
        raise ValueError('Invalid SEC contact')
    if contact.lower().endswith('@users.noreply.github.com'):
        print('::warning::Configure SEC_CONTACT with a monitored organisational email.')
    payload = {}
    stopped = False
    retries = 0
    # Leave time in the existing nine-minute job for the publisher and checks.
    deadline = time.monotonic() + 330
    for name, cik in ISSUERS.items():
        item = payload[name] = dict(cik=cik, status='deferred')
        if stopped:
            continue
        req = urllib.request.Request(f'https://data.sec.gov/api/xbrl/companyfacts/CIK{cik:010d}.json',
                                     headers={'User-Agent': f'HydraStack Hydra Intel/2.0 {contact}'})
        delay = 1.1
        for attempt in range(2):
            if time.monotonic() + delay + 22 > deadline:
                stopped = True
                print('::warning::SEC collection time budget reached. Remaining issuers deferred.')
                break
            time.sleep(delay)
            retry = False
            wait = 0
            try:
                with opener.open(req, timeout=22) as response:
                    raw = response.read(32_000_001)
                if len(raw) > 32_000_000:
                    raise ValueError('response limit')
                rows = quarters(json.loads(raw), cik)
                item.update(status='ok' if rows else 'no_quarters', quarters=rows)
            except urllib.error.HTTPError as exc:
                exc.close()
                wait = retry_after((exc.headers or {}).get('Retry-After'))
                blocked = exc.code in (403, 429)
                item['status'] = 'blocked' if blocked else ('absent' if exc.code == 404 else 'error')
                retry = exc.code in (408, 500, 502, 503, 504)
                print(f'::warning::SEC HTTP {exc.code} for CIK {cik}.')
                # Stop for the entire origin on access restrictions or long holds.
                stopped = blocked or wait is None or wait > 30
                if wait:
                    print(f'::warning::SEC requested a minimum pause of {wait}s. Respect this before another run.')
            except (OSError, IncompleteRead) as exc:
                item['status'] = 'error'
                retry = isinstance(getattr(exc, 'reason', exc),
                                   (TimeoutError, ConnectionError, IncompleteRead))
            except (ValueError, TypeError, KeyError, AttributeError):
                item['status'] = 'error'
            if stopped or not retry or attempt or retries >= 3:
                # No other issuer can be requested during an outstanding hold.
                stopped = stopped or bool(wait)
                break
            delay = max(4, wait)
            retries += 1
        print(name, item['status'], len(item.get('quarters', [])))
    Path('packet.json').write_text(json.dumps(payload, allow_nan=False))
    fresh = sum(item['status'] == 'ok' for item in payload.values())
    if fresh < len(payload):
        state = 'partial coverage' if fresh else 'no fresh quarterly data'
        print(f'::warning::SEC {state}, {fresh}/{len(payload)} issuers refreshed, {retries} retries scheduled.')


if __name__ == '__main__':
    collect()
