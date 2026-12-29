"""Hydra Intel 2.0. No database credentials in this process."""
import datetime as dt
import json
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


def collect():
    opener = urllib.request.build_opener(NoRedirect())
    contact = os.environ['SEC_CONTACT']
    if not re.fullmatch(r'[\w.+-]+@[\w.-]+', contact):
        raise ValueError('Invalid SEC contact')
    payload = {}
    stopped = False
    for name, cik in ISSUERS.items():
        item = payload[name] = dict(cik=cik, status='deferred')
        if stopped:
            continue
        time.sleep(1.1)
        req = urllib.request.Request(f'https://data.sec.gov/api/xbrl/companyfacts/CIK{cik:010d}.json',
                                     headers={'User-Agent': f'HydraStack Hydra Intel/2.0 {contact}'})
        try:
            with opener.open(req, timeout=22) as response:
                raw = response.read(32_000_001)
            if len(raw) > 32_000_000:
                raise ValueError('response limit')
            rows = quarters(json.loads(raw), cik)
            item.update(status='ok' if rows else 'no_quarters', quarters=rows)
        except urllib.error.HTTPError as exc:
            stopped = exc.code in (403, 429)
            item['status'] = 'blocked' if stopped else ('absent' if exc.code == 404 else 'error')
        except (OSError, ValueError, TypeError, KeyError, AttributeError):
            item['status'] = 'error'
        print(name, item['status'], len(item.get('quarters', [])))
    Path('packet.json').write_text(json.dumps(payload, allow_nan=False))


if __name__ == '__main__':
    collect()
