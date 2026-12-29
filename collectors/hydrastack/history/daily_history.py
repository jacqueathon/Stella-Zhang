"""Private 2024 onward OC/LA early-career discovery. No live job writes."""
import calendar
import datetime as dt
import json
import os
import re
import sys
import urllib.request as http

REPOS = ('Summer2026-Internships', 'New-Grad-Positions')
CITIES = "Aliso Viejo|Anaheim|Brea|Buena Park|Costa Mesa|Cypress|Dana Point|Fountain Valley|Fullerton|Garden Grove|Huntington Beach|Irvine|La Habra|La Palma|Laguna Beach|Laguna Hills|Laguna Niguel|Laguna Woods|Lake Forest|Los Alamitos|Mission Viejo|Newport Beach|Orange|Placentia|Rancho Santa Margarita|San Clemente|San Juan Capistrano|Santa Ana|Seal Beach|Stanton|Tustin|Villa Park|Westminster|Yorba Linda|Foothill Ranch|Newport Coast|Rancho Mission Viejo|Agoura Hills|Alhambra|Arcadia|Artesia|Avalon|Azusa|Baldwin Park|Bell|Bell Gardens|Bellflower|Beverly Hills|Bradbury|Burbank|Calabasas|Carson|Cerritos|Claremont|Commerce|Compton|Covina|Cudahy|Culver City|Diamond Bar|Downey|Duarte|El Monte|El Segundo|Gardena|Glendale|Glendora|Hawaiian Gardens|Hawthorne|Hermosa Beach|Hidden Hills|Huntington Park|Industry|City of Industry|Inglewood|Irwindale|La Cañada Flintridge|La Habra Heights|La Mirada|La Puente|La Verne|Lakewood|Lancaster|Lawndale|Lomita|Long Beach|Los Angeles|Lynwood|Malibu|Manhattan Beach|Maywood|Monrovia|Montebello|Monterey Park|Norwalk|Palmdale|Palos Verdes Estates|Paramount|Pasadena|Pico Rivera|Pomona|Rancho Palos Verdes|Redondo Beach|Rolling Hills|Rolling Hills Estates|Rosemead|San Dimas|San Fernando|San Gabriel|San Marino|Santa Clarita|Santa Fe Springs|Santa Monica|Sierra Madre|Signal Hill|South El Monte|South Gate|South Pasadena|Temple City|Torrance|Vernon|Walnut|West Covina|West Hollywood|Westlake Village|Whittier|Marina del Rey|Playa Vista|Woodland Hills|Venice|Sherman Oaks|Hollywood|Van Nuys|Universal City|Chatsworth|Northridge|Valencia|Encino|Sylmar|Canoga Park|Rowland Heights|Westwood"
LOCAL = re.compile(r"^(?:" + re.escape(CITIES).replace(r"\|", "|") + r"),\s*(?:CA|California)\b", re.I)
ALIASES = {'anduril': 'Anduril Industries', 'rocketlabusa': 'Rocket Lab',
           'rocketlabcorporation': 'Rocket Lab', 'playstation': 'PlayStation Global'}


def key(name):
    return re.sub('[^a-z0-9]', '', name.lower())


def plan(state, today):
    """Each file covers all employers. Favour months missing for the weakest group."""
    jobs = []
    done = {tuple(x) for x in state['done']}
    for year in range(2024, today.year + 1):
        for month in range(1, 13):
            end = dt.date(year, month, calendar.monthrange(year, month)[1])
            if end > today:
                continue
            q = f'{year}Q{(month-1)//3+1}'
            gaps = [len(qs) for qs in state['companies'].values() if q not in qs]
            score = sum(1/(1+n)**2 for n in gaps)
            for repo in REPOS:
                slot = (repo, end.isoformat())
                if slot not in done:
                    jobs.append((-score, slot))
    # Rotate two additional slots each day so a broken snapshot cannot block others.
    jobs.sort()
    if len(jobs) <= 4:
        return [item[1] for item in jobs]
    rest = jobs[2:]
    i = today.toordinal() % len(rest)
    return [item[1] for item in jobs[:2] + (rest+rest)[i:i+2]]


def extract(rows, companies, observed):
    index = {key(c): c for c in companies}
    if len(index) != len(companies):
        raise ValueError('ambiguous employer')
    index.update({k: v for k, v in ALIASES.items() if v in companies})
    found = []
    if not isinstance(rows, list) or not rows:
        raise ValueError('empty snapshot')
    if not any(isinstance(r, dict) and {'company_name','locations','date_posted','id','url','title'} <= r.keys() for r in rows):
        raise ValueError('unknown schema')
    for row in rows:
        try:
            name = index.get(key(row['company_name']))
            loc = row['locations']
            if not name or not isinstance(loc, list) or not any(LOCAL.match(s.strip()) for s in loc):
                continue
            date = dt.datetime.fromtimestamp(float(row['date_posted']), dt.timezone.utc).date().isoformat()
            title, url, aid = row['title'].strip(), row['url'].strip(), row['id']
            if not ('2024-01-01' <= date <= observed and title
                    and re.fullmatch(r'https://[^\s]+', url) and re.fullmatch('[0-9a-f-]{36}', aid)):
                continue
            found.append(dict(employer=name, title=title, locations='; '.join(loc),
                              reported_date=date, source_url=url, archive_id=aid))
        except (TypeError, KeyError, ValueError, OverflowError, AttributeError, OSError):
            continue
    return sorted(found, key=lambda r: (len(companies[r['employer']]), r['reported_date'], r['archive_id']))


def download(url):
    with http.urlopen(url, timeout=45) as response:
        return json.load(response)


def snapshot(repo, cutoff, companies):
    commits = download(f'https://api.github.com/repos/SimplifyJobs/{repo}/commits?sha=dev&until={cutoff}T23:59:59Z&per_page=1')
    rev = commits[0]['sha']
    observed = commits[0]['commit']['committer']['date'][:10]
    if not re.fullmatch('[0-9a-f]{40}', rev) or observed > cutoff:
        raise ValueError('invalid snapshot')
    data = download(f'https://raw.githubusercontent.com/SimplifyJobs/{repo}/{rev}/.github/scripts/listings.json')
    return dict(repo=repo, cutoff=cutoff, revision=rev, observed=observed,
                rows=extract(data, companies, observed))


class NoRedirect(http.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def rpc(method, body):
    base = os.environ['SUPABASE_URL'].rstrip('/')
    if not re.fullmatch(r'https://[a-z0-9]+\.supabase\.co', base):
        raise ValueError('invalid project URL')
    token = os.environ['SUPABASE_SECRET_KEY']
    headers = {'apikey': token, 'Content-Type': 'application/json'}
    if token.startswith('eyJ'):
        headers['Authorization'] = 'Bearer ' + token
    req = http.Request(base+'/rest/v1/rpc/'+method, json.dumps(body).encode(), headers)
    with http.build_opener(NoRedirect).open(req, timeout=45) as response:
        return json.load(response)


def run(save=False):
    state = rpc('history_discovery_plan', {})
    selected = plan(state, dt.datetime.now(dt.timezone.utc).date())
    print('Employers:', len(state['companies']), 'Selected snapshots:', len(selected))
    if not selected:
        print('::notice::All available monthly slots processed. No snapshots downloaded.')
    failed = 0
    for repo, cutoff in selected:
        try:
            batch = snapshot(repo, cutoff, state['companies'])
            count = rpc('save_history_snapshot', {'batch':batch}) if save else 'preview'
            print(repo, cutoff, 'matched', len(batch['rows']), 'added', count)
        except Exception as error:
            failed += 1
            print('::error::', repo, cutoff, type(error).__name__, getattr(error, 'code', ''))
    return int(bool(failed))


if __name__ == '__main__':
    sys.exit(run(sys.argv[1:] == ['--save']))
