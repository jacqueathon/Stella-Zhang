"""Run only the private Hydra Intel V2.1 RPCs. Preview by default."""
import argparse
from http.client import HTTPSConnection
import json
import os
from pathlib import Path
import sys

# Run with python3 -I, and import only from the checked-out tool directory.
sys.path.insert(0, str(Path(__file__).resolve().parent))
from editorial import assemble
from reader import render

HOST = 'ifjnbaphheuhunpvyqvk.supabase.co'


def rpc(operation, payload):
    if operation not in ('input', 'save') or os.environ['SUPABASE_URL'].rstrip('/') != 'https://' + HOST:
        raise ValueError('Unexpected project or operation')
    key = os.environ['SUPABASE_SECRET_KEY']
    headers = {'apikey': key, 'Content-Type': 'application/json'}
    if key.startswith('eyJ'):
        headers['Authorization'] = 'Bearer ' + key
    conn = HTTPSConnection(HOST, timeout=45)
    try:
        conn.request('POST', f'/rest/v1/rpc/hydra_editorial_{operation}_v21',
                     json.dumps(payload, allow_nan=False), headers)
        response = conn.getresponse()
        if response.status != 200:
            raise RuntimeError(f'Editorial {operation} HTTP {response.status}')
        raw = response.read(6_000_001)
        if len(raw)>6_000_000:
            raise ValueError('Input limit exceeded')
        return json.loads(raw)
    finally:
        conn.close()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--save', action='store_true', help='Replace the private snapshot atomically')
    parser.add_argument('--reader', type=Path, help='Create a new local private HTML review file')
    args = parser.parse_args()
    rows = rpc('input', {})
    batch, pilots = assemble(rows)
    page = render(pilots)
    print('Employer packets',len(batch),'Private drafts',len(pilots),
          'Eligible events',sum(m[3] is None for v in batch.values() for m in v['marks']))
    if args.save:
        result = rpc('save', {'batch':batch})
        if result['employers']!=len(batch) or result['pilots']!=len(pilots):
            raise ValueError('Unexpected save counts')
        print('Saved private snapshot')
    if args.reader:
        with args.reader.open('x', encoding='utf-8') as output:
            output.write(page)


if __name__ == '__main__':
    main()
