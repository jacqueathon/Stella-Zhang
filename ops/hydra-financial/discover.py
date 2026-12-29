"""Credential-free discovery. Write data as JSON, never as executable output."""
import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import sys

sys.path.insert(0,str(Path(__file__).resolve().parent))
from engine import DIRECTORY
from relations import collect


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('output',type=Path)
    parser.add_argument('--fallback-probe',action='store_true',
                        help='Limit PR checks to the four listings that needed direct releases')
    args=parser.parse_args()
    dest=args.output
    day=datetime.now(timezone.utc).date().isoformat()
    results={}
    for name, cfg in DIRECTORY.items():
        if args.fallback_probe and not cfg.get('probe_fallback'):
            continue
        try:
            results[name]=collect(cfg,day)
        except (OSError,ValueError,AttributeError,RuntimeError,IndexError):
            results[name]=dict(status='error',documents=[],quarters=[])
        print(name,results[name]['status'],len(results[name]['documents']),flush=True)
    with dest.open('x',encoding='utf-8') as h:
        json.dump(dict(day=day,results=results),h,allow_nan=False)


if __name__=='__main__':
    main()
