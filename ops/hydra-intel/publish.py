"""Refresh via the existing RPC. Optional read-only financial fallback for the operator."""
from datetime import datetime, timezone
import sys
import json
import os
import http.client
from pathlib import Path

HOST = 'ifjnbaphheuhunpvyqvk.supabase.co'


def fallback_rows(packet, rows, engine, today):
    """Yield public, reported quarterly revenues. Never merge them into the SEC packet."""
    for name, item in packet.items():
        if item['status'] == 'ok':
            continue
        cfg = engine.DIRECTORY.get(name)
        if not cfg or cfg['name'] != name or cfg['cik'] != item['cik'] or not cfg['cik']:
            continue
        try:
            candidates = [engine.baseline(x, cfg, today) for x in engine.STATEMENTS
                          if x['name'] == name and 'annual' not in x]
            cached = [row for row in rows if row.get('name') == name]
            if len(cached) == 1 and (cached[0]['website'], cached[0]['cik']) == (cfg['website'], cfg['cik']):
                candidates.extend(engine.cached(cached[0], cfg, today))
            periods, conflicts = engine.reconcile(candidates)
            if any(c.get('metric', 'revenue') == 'revenue' for c in conflicts):
                continue
            for period in periods:
                revenue = period['metrics'].get('revenue')
                if not revenue or revenue['method'] != 'reported' or revenue['unit'] != 'USD':
                    continue
                source, = revenue['sources']
                end, filed = (datetime.fromisoformat(x).date() for x in (period['end'], source['filed']))
                amount, url = revenue['value'], source['url']
                # Do not expose database text. URLs are built from validated SEC accessions
                # or pulled from the reviewed public statements registry.
                if (end <= filed <= today and (today-end).days <= 180 and (today-filed).days <= 120
                        and type(amount) in (int, float) and 0 <= amount < 10**16
                        and engine.official(url, cfg)):
                    yield f'- {name} | quarter ended {end} | USD {amount:,} | [filed {filed}](<{url}>)'
                break
        except (KeyError, TypeError, ValueError, OverflowError, AttributeError):
            continue


def fallback_summary(packet):
    missing = sum(x['status'] != 'ok' for x in packet.values())
    if not missing:
        return
    print(f'### SEC gaps for {missing} issuers. Reviewed or cached quarterly revenue follows.')
    # The same V2.2 ledger handles entity checks and conflicting financial statements.
    # Do not contact an issuer from a credentialled step or modify the V2.2 snapshot.
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'hydra-financial'))
    import engine
    import worker
    try:
        rows = worker.rpc('input', {})
        if not isinstance(rows, list):
            raise ValueError('Invalid financial snapshot')
    except (OSError, http.client.HTTPException, RuntimeError, ValueError):
        print('::warning::Financial cache unavailable. Using reviewed statements only.')
        rows = []
    lines = list(fallback_rows(packet, rows, engine, datetime.now(timezone.utc).date()))
    for line in lines:
        print(line)
    print(f'Fallback coverage {len(lines)}/{missing}. No fresh SEC data for these issuers.')


def publish():
    if os.environ['SUPABASE_URL'].rstrip('/') != 'https://' + HOST:
        raise ValueError('Unexpected database project')
    packet = json.loads(Path('packet.json').read_text())
    key = os.environ['SUPABASE_SECRET_KEY']
    headers = {'apikey': key, 'Content-Type': 'application/json'}
    if key.startswith('eyJ'):
        headers['Authorization'] = 'Bearer ' + key
    conn = http.client.HTTPSConnection(HOST, timeout=60)
    try:
        conn.request('POST', '/rest/v1/rpc/hydra_intel_refresh_v2',
                     json.dumps({'packet': packet}, allow_nan=False), headers)
        response = conn.getresponse()
        if response.status != 200:
            raise RuntimeError(f'Hydra Intel RPC HTTP {response.status}')
        result = json.load(response)
        print('Hydra Intel', {k: int(result[k]) for k in
              ('employers','openings','with_events','with_financials','with_baseline')})
    finally:
        conn.close()
    try:
        fallback_summary(packet)
    except (ImportError, OSError, ValueError, KeyError, TypeError, AttributeError):
        print('::warning::Financial fallback unavailable. Check V2.2 data and configuration.')


if __name__ == '__main__':
    publish()
