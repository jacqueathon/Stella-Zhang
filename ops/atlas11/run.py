"""Public network step. No user input, storage keys, downloaded code or paid APIs."""
import datetime as dt
import json
import os
from pathlib import Path
from collect import PANEL, scan, futures
from sources import enrich


def run(mode):
    if mode not in ('full','feeds') or os.environ.get('SUPABASE_SECRET_KEY') or len(PANEL)!=95:
        raise ValueError('Unexpected execution environment')
    if mode=='full':
        with futures.ThreadPoolExecutor(max_workers=6) as pool:
            rows=[f.result() for f in futures.as_completed([pool.submit(scan,k,v,weekly=dt.datetime.now(dt.timezone.utc).weekday()==6 and dt.datetime.now(dt.timezone.utc).hour<12 and os.getenv("WEEKLY")=="true") for k,v in PANEL.items()])]
    else:
        rows=[dict(employer=k,pages=0,feeds=0,social=[],items=[],state='feeds') for k in PANEL]
    states=enrich(rows,mode=='feeds')
    Path('activity.json').write_text(json.dumps(dict(mode=mode,rows=rows,sources=states),ensure_ascii=False))
    print('Employers:',len(rows),'Readable:',sum(bool(r['pages']) for r in rows),
          'Shared sources read:',list(states.values()).count('read'),'of',len(states))


if __name__=='__main__':
    run(os.getenv('MODE','full'))
