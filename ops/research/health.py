"""Check elapsed time since scheduled success. Manual previews never reset the clock."""
import datetime as dt
import json
import os
import sys
import urllib.request as http

LIMITS = {'hydrastack-collector': 10, 'hydrastack-remote': 12, 'collector-guard': 12,
          'workday-daily': 40, 'employer-discovery': 40, 'historical-discovery': 40,
          'professional-history': 40, 'hydrastack-targeted-recovery': 40,
          'atlas-collectors': 40, 'atlas-intelligence-v12': 40, 'atlas-activity-v11': 30,
          'hydra-intel': 40, 'hydra-timelines': 40, 'hydra-financial': 40, 'hydra-editorial': 40,
          'atlas-daily-waves': 40, 'jordan-daily-events': 40, 'zal-daily-articles': 40,
          'priority-directory': 40, 'hydrastack-public-indicators': 216, 'research-review': 216}


def assess(runs, now, limit):
    done = [r for r in runs if r['event']=='schedule' and r['head_branch']=='main'
            and r['status']=='completed']
    dates = [dt.datetime.fromisoformat(r['updated_at'].replace('Z','+00:00'))
             for r in done if r['conclusion']=='success']
    if not dates:
        return 'error', 'no scheduled success in latest 20 runs'
    age = (now-max(dates)).total_seconds()/3600
    level = 'error' if age>limit else 'warning' if done[0]['conclusion']!='success' else 'notice'
    return level, f'last success {age:.1f}h ago, threshold {limit}h, latest {done[0]["conclusion"]}'


def main():
    failed = False
    base = 'https://api.github.com/repos/jacqueathon/Stella-Zhang/actions/workflows/'
    for name, limit in LIMITS.items():
        try:
            link = base + name + '.yml/runs?branch=main&event=schedule&per_page=20'
            req = http.Request(link, headers={'Authorization':'Bearer '+os.environ['GH_TOKEN']})
            with http.urlopen(req, timeout=12) as res:
                runs = json.load(res)['workflow_runs']
            level, message = assess(runs, dt.datetime.now(dt.timezone.utc), limit)
        except Exception as exc:
            level, message = 'error', type(exc).__name__
        print(f'::{level}::{name} {message}')
        failed |= level=='error'
    return int(failed)


if __name__=='__main__':
    sys.exit(main())
