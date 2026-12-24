"""Secret-bearing step. Only contacts the fixed Supabase project."""
import http.client
import json
import os
import sys
import time
from pathlib import Path

def call(payload):
    key=os.environ['SUPABASE_SECRET_KEY'].strip()
    host='ifjnbaphheuhunpvyqvk.supabase.co'
    if not key or os.environ['SUPABASE_URL'].rstrip('/')!='https://'+host:
        raise SystemExit('Check the collector environment')
    headers={'Content-Type':'application/json','apikey':key}
    if not key.startswith('sb_secret_'):
        headers['Authorization']='Bearer '+key
    for i in range(3):
        conn=http.client.HTTPSConnection(host,timeout=45)
        try:
            conn.request('POST','/rest/v1/rpc/zal_newsroom',json.dumps({'req':payload},ensure_ascii=False).encode(),headers)
            res=conn.getresponse()
            if res.status==200:
                return json.loads(res.read())
            if res.status<500 and res.status!=429:
                raise SystemExit(f'Archive HTTP {res.status}. Check migration, quota and secrets.')
        except (OSError,http.client.HTTPException):
            pass
        finally:
            conn.close()
        time.sleep(2**i)
    raise SystemExit('Archive temporarily unavailable')

if __name__=='__main__':
    if sys.argv[1]=='inventory':
        Path('inventory.json').write_text(json.dumps(call({'op':'inventory'})))
    elif sys.argv[1]=='append':
        items=json.loads(Path('candidates.json').read_text())
        saved=0
        for i in range(0,len(items),3):
            result=call(dict(op='append',items=items[i:i+3]))
            saved+=result['inserted']
            if result['remaining']==0:
                print('Daily limit reached')
                break
        print('New private article bodies saved',saved)
