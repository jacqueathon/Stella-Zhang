"""Secret-bearing step. Only contacts the fixed Supabase project."""
import http.client
import json
import os
import sys
import time
from collections import Counter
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

def report(checks,result):
    good={'matched','no_match'}
    readable=[c for c in checks if c['state'] in good]
    hosts={c['host'] for c in readable}
    failures=Counter(c['state'] for c in checks if c['state'] not in good)
    state='failed' if not readable else 'partial' if failures else 'complete'
    summary=[f"Atlas metadata {state}. Read {len(readable)} of {len(checks)} routes across {len(hosts)} accessible hosts."]
    if failures:
        summary.append('Unavailable routes: '+', '.join(f'{k} {v}' for k,v in sorted(failures.items())))
    for key in ('checked','new_records','employers_with_additions'):
        summary.append(f"- {key} {int(result[key])}")
    with open(os.environ['GITHUB_STEP_SUMMARY'],'a') as out:
        print(*summary,sep='\n',file=out)
    print(('::warning::' if failures else '::notice::')+summary[0])
    if len(readable)<18:
        raise SystemExit('Source degradation. Successful records kept.')


if __name__=='__main__':
    path=Path('private.json')
    if path.is_symlink() or path.stat().st_size>950000:
        raise SystemExit('Invalid file')
    payload=json.loads(path.read_text())
    payload['run']=os.environ['GITHUB_RUN_ID']+'-'+os.environ['GITHUB_RUN_ATTEMPT']
    result=call(payload)
    report(payload['checks'],result)
