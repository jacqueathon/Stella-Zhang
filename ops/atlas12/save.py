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
            conn.request('POST','/rest/v1/rpc/atlas12_review',json.dumps({'req':payload},ensure_ascii=False).encode(),headers)
            res=conn.getresponse()
            if res.status==200:
                return json.loads(res.read())
            if res.status<500 and res.status!=429:
                raise SystemExit(f'Activity HTTP {res.status}. Check migration, quota and secrets.')
        except (OSError,http.client.HTTPException):
            pass
        finally:
            conn.close()
        time.sleep(2**i)
    raise SystemExit('Activity temporarily unavailable')

if __name__=='__main__':
    path=Path('private.json')
    if path.is_symlink() or path.stat().st_size>950000:
        raise SystemExit('Invalid file')
    payload=json.loads(path.read_text())
    payload['run']=os.environ['GITHUB_RUN_ID']+'-'+os.environ['GITHUB_RUN_ATTEMPT']
    result=call(payload)
    count=sum(c['state'] in ('matched','no_match') for c in payload['checks'])
    with open(os.environ['GITHUB_STEP_SUMMARY'],'a') as out:
        out.write(f"Sources read {count} of {len(payload['checks'])}\n")
        for key in ('checked','new_records','employers_with_additions'):
            out.write(f"- {key} {int(result[key])}\n")
    if count<18:
        raise SystemExit('Source degradation. Successful records kept.')
