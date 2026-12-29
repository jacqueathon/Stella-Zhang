"""Use only the two V2.2 RPCs. Never connect to an issuer from this step."""
import argparse
from datetime import datetime, timezone
from http.client import HTTPSConnection
import json
import os
from pathlib import Path
import sys

sys.path.insert(0,str(Path(__file__).resolve().parent))
from engine import build, DIRECTORY

HOST='ifjnbaphheuhunpvyqvk.supabase.co'


def rpc(operation, payload):
    if operation not in ('input','save') or os.environ['SUPABASE_URL'].rstrip('/')!='https://'+HOST:
        raise ValueError('Unexpected financial destination')
    key=os.environ['SUPABASE_SECRET_KEY']
    headers={'apikey':key,'Content-Type':'application/json'}
    if key.startswith('eyJ'):
        headers['Authorization']='Bearer '+key
    conn=HTTPSConnection(HOST,timeout=60)
    try:
        conn.request('POST',f'/rest/v1/rpc/hydra_financial_{operation}_v22',
                     json.dumps(payload,allow_nan=False),headers)
        res=conn.getresponse()
        if res.status!=200:
            raise RuntimeError(f'Financial {operation} HTTP {res.status}')
        raw=res.read(6_000_001)
        if len(raw)>6_000_000:
            raise ValueError('Unexpected snapshot size')
        return json.loads(raw)
    finally:
        conn.close()


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('input',type=Path)
    parser.add_argument('--save',action='store_true')
    args=parser.parse_args()
    if args.input.is_symlink() or args.input.stat().st_size>1_200_000:
        raise ValueError('Invalid discovery output')
    discovery=json.loads(args.input.read_text(encoding='utf-8'))
    ir=discovery['results']
    day=datetime.now(timezone.utc).date().isoformat()
    if discovery['day']!=day or set(ir)!=set(DIRECTORY):
        raise ValueError('Stale or incomplete IR run')
    data=build(rpc('input',{}),ir,day)
    print('Employers',len(data),'Eight revenue periods',sum(x['consecutive']==8 for x in data.values()))
    if args.save:
        res=rpc('save',{'batch':data})
        if res['employers']!=len(data):
            raise ValueError('Save count mismatch')
        print('Financial snapshots saved',int(res['with_quarters']))
    failed=sum(x['status'] not in ('ok','no_new_documents') for x in ir.values())
    if failed:
        print(f'::warning::{failed} investor sources blocked, incomplete or unavailable. See discovery status.')
    if not any(x['documents'] for x in ir.values()):
        raise SystemExit('No IR documents retrieved. Inspect discovery statuses. Cached reports retained.')


if __name__=='__main__':
    main()
