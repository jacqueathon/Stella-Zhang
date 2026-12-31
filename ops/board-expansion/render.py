"""Render an offline regional search page with validated employer links."""
import datetime
import json
import re
from pathlib import Path
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

HERE = Path(__file__).resolve().parent
UUID = r'[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}'
PATHS = {
    'boards.greenhouse.io': r'/[\w.-]+/jobs/(\d+)',
    'job-boards.greenhouse.io': r'/[\w.-]+/jobs/(\d+)',
    'jobs.lever.co': r'/[\w.-]+/(' + UUID + ')',
    'jobs.ashbyhq.com': r'/[\w.-]+/(' + UUID + ')',
    'jobs.smartrecruiters.com': r'/[\w.-]+/(\d+(?:-[\w%-]+)?)',
    'www.weareroku.com': r'/jobs/(\d+)',
    'www.neros.tech': r'/role\?gh_jid=(\d+)',
}

def identity(row):
    url = row['url']
    if re.search(r'[\s\\#]', url):
        raise ValueError('Malformed link')
    parsed = urlsplit(url)
    if parsed.scheme != 'https' or parsed.netloc not in PATHS:
        raise ValueError('Unexpected posting origin')
    path = parsed.path + (('?' + parsed.query) if parsed.query else '')
    match = re.fullmatch(PATHS[parsed.netloc], path)
    if not match or match[1] != row['id'] or '/./' in path or '/../' in path:
        raise ValueError('Mismatched posting ID')
    host = parsed.netloc.replace('job-boards.greenhouse.io','boards.greenhouse.io')
    if host == 'jobs.smartrecruiters.com':
        path = path.rsplit('/',1)[0] + '/' + match[1].split('-')[0]
    return host + path

def grouping(data):
    seen = set()
    groups = {}
    for job in data['jobs']:
        ident = identity(job)
        if ident in seen:
            raise ValueError('Duplicate posting')
        seen.add(ident)
        if job['county'] not in ('Orange County', 'Los Angeles County'):
            raise ValueError('Unexpected geography')
        group = tuple(job[k].strip().lower() for k in ('employer','title','location'))
        if not all(group):
            raise ValueError('Empty posting label')
        item = groups.setdefault(group, [job['employer'], job['title'].strip(), job['location'].strip(),
            job['county'], job['provider'] == 'existing', job.get('merage',''), bool(job.get('history')),
            bool(job.get('analytics')), bool(job.get('early')), []])
        if item[4] != (job['provider']=='existing'):
            raise ValueError('Review overlapping employers')
        item[-1].append(job['url'])
    return sorted(groups.values(),key=lambda j:(-int(j[7]), -int(j[8]), -int(bool(j[5]))-int(j[6]),j[1].lower(),j[0]))

def render(data):
    observed = datetime.datetime.fromisoformat(data['observed'].replace('Z','+00:00'))
    rows = grouping(data)
    payload = dict(date=observed.astimezone(ZoneInfo('America/Los_Angeles')).strftime('%d %B %Y'),
                   failed=int(data['failed']),rows=rows)
    # Treat every employer label and title as untrusted text.
    encoded = json.dumps(payload,separators=(',',':')).replace('<',r'\u003c').replace('>',r'\u003e').replace('&',r'\u0026')
    return (HERE/'explore.html').read_text(encoding='utf-8').replace('@@PAYLOAD@@',encoded)

if __name__=='__main__':
    data = json.loads(Path('regional-preview.json').read_text(encoding='utf-8'))
    Path('HydraStack-Regional-Jobs.html').write_text(render(data),encoding='utf-8')
