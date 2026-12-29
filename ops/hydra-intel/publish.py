"""Send one bounded request to the dedicated RPC. No redirects or third-party access."""
import json
import os
import http.client
from pathlib import Path

HOST = 'ifjnbaphheuhunpvyqvk.supabase.co'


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


if __name__ == '__main__':
    publish()
