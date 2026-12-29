"""Use only the two V2.3 RPCs. Never connect to an issuer from this step."""
import argparse
from datetime import datetime, timezone
from http.client import HTTPSConnection
import json
import os
from pathlib import Path
import sys

sys.path.insert(0,str(Path(__file__).resolve().parent))
from stories import build, ordered
from reader23 import render

HOST='ifjnbaphheuhunpvyqvk.supabase.co'


def rpc(operation, payload):
    if operation not in ('input','save') or os.environ['SUPABASE_URL'].rstrip('/')!='https://'+HOST:
        raise ValueError('Unexpected timeline destination')
    key=os.environ['SUPABASE_SECRET_KEY']
    headers={'apikey':key,'Content-Type':'application/json'}
    if key.startswith('eyJ'):
        headers['Authorization']='Bearer '+key
    conn=HTTPSConnection(HOST,timeout=60)
    try:
        conn.request('POST',f'/rest/v1/rpc/hydra_timeline_{operation}_v23',
                     json.dumps(payload,allow_nan=False),headers)
        res=conn.getresponse()
        if res.status!=200:
            raise RuntimeError(f'Timeline {operation} HTTP {res.status}')
        raw=res.read(6_000_001)
        if len(raw)>6_000_000:
            raise ValueError('Unexpected snapshot size')
        return json.loads(raw)
    finally:
        conn.close()


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--save',action='store_true')
    parser.add_argument('--reader',type=Path,help='Create a new private, local HTML file')
    args=parser.parse_args()
    day=datetime.now(timezone.utc).date().isoformat()
    rows=rpc('input',{})
    out=build(rows,day)
    page=render(ordered(out))
    print('Employers',len(out),'with timelines',sum(bool(r['timeline']) for r in out.values()))
    if args.save:
        saved=rpc('save',{'batch':out})
        if saved['employers']!=len(out):
            raise ValueError('Timeline count mismatch')
        print('Saved private draft batch')
    if args.reader:
        with args.reader.open('x',encoding='utf-8') as html:
            html.write(page)


if __name__=='__main__':
    main()
