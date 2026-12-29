"""Public sources only. Emit dated evidence for review, never live jobs or scores."""
import argparse
import csv
import datetime as dt
import html
import io
import json
import os
from pathlib import Path
import re
import sys
import urllib.parse as url
import urllib.request as http
import zipfile

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'collectors/hydrastack/history'))
from daily_history import CITIES, LOCAL
from professional import HF, HOSTS, sources, classify

CA = 'https://business.ca.gov/awardee-list/'
TABLE = 'https://business.ca.gov/wp-admin/admin-ajax.php?action=wp_ajax_ninja_tables_public_action&table_id=78696&target_action=get-all-data'
SEC = 'https://www.sec.gov/data-research/sec-markets-data/form-d-data-sets'
FDA = 'https://api.fda.gov/device/510k.json'
TODAY = dt.datetime.now(dt.timezone.utc).date()
PANEL = set(json.loads((ROOT / 'ops/atlas11/panel.json').read_text()))
for names in json.loads((ROOT / 'collectors/hydrastack/merage-employers.json').read_text()).values():
    PANEL.update(names)
REGION = re.compile(r'\b(?:' + CITIES + r'|Orange County|LA County)\b', re.I)


def get(link, limit=32_000_000):
    agent = 'HydraStack research'
    if link.startswith('https://www.sec.gov/'):
        contact = os.getenv('SEC_CONTACT', '').strip()
        if not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', contact):
            raise ValueError('Configure SEC_CONTACT')
        agent += ' ' + contact
    with http.urlopen(http.Request(link, headers={'User-Agent': agent}), timeout=60) as res:
        if url.urlsplit(res.url).scheme != 'https':
            raise ValueError('Unexpected redirect')
        data = res.read(limit + 1)
    if len(data) > limit:
        raise ValueError('Download exceeded limit')
    return data


def normal(name):
    text = re.sub('[^a-z0-9]+', ' ', name.lower()).strip()
    return re.sub(r'( (inc|incorporated|corp|corporation|llc|ltd))+$', '', text)


WATCH = {normal(n) for n in PANEL if len(normal(n)) >= 5}


def relevant(name, location):
    return normal(name) in WATCH or bool(REGION.search(location))


def california():
    rows = json.loads(get(TABLE))
    if not isinstance(rows, list) or not rows:
        raise ValueError('Award table unavailable')
    for item in rows:
        row = item['value']
        name, city = row['name'].strip(), row['primarylocations']
        if not name or not relevant(name, city):
            continue
        day = dt.date.fromisoformat(row['dateagreementapprovedyyyymmdd'].replace('/', '-'))
        if day > TODAY:
            continue
        link = re.search(r'href="((?:https:)?//business\.ca\.gov/wp-content/uploads/[^"]+\.pdf)"',
                         row['downloadlink'], re.I)
        yield dict(id=str(row['___id___']), employer=name, location=city, date=str(day),
                   committed_jobs=row['netincreaseoffulltimeemployees'], investment=row['investments'],
                   credit=row['amountoftaxcredit'], recaptured=row['amountrecaptured'],
                   source=url.urljoin(CA, html.unescape(link[1])) if link else CA)


def form_d(data, link):
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        def table(name):
            info, = [i for i in archive.infolist() if Path(i.filename).name.upper() == name+'.TSV']
            if info.file_size > 48_000_000:
                raise ValueError('Oversized SEC table')
            with archive.open(info) as stream:
                yield from csv.DictReader(io.TextIOWrapper(stream, encoding='utf-8-sig'),
                                          delimiter='\t', quoting=csv.QUOTE_NONE)
        subs = {r['ACCESSIONNUMBER']: r for r in table('FORMDSUBMISSION')}
        offers = {r['ACCESSIONNUMBER']: r for r in table('OFFERING')}
        if not subs or not offers:
            raise ValueError('Missing filings')
        for r in table('ISSUERS'):
            if r['IS_PRIMARYISSUER_FLAG'] != 'YES':
                continue
            name, city = r['ENTITYNAME'], r['CITY'] or ''
            if not name or not relevant(name, city if r['STATEORCOUNTRY']=='CA' else ''):
                continue
            key = r['ACCESSIONNUMBER']
            sub, offer = subs[key], offers[key]
            if sub['TESTORLIVE'] != 'LIVE' or sub['SUBMISSIONTYPE'] not in ('D','D/A'):
                continue
            day = dt.datetime.strptime(sub['FILING_DATE'], '%d-%b-%Y').date()
            if day <= TODAY:
                yield dict(id=key, employer=name, cik=r['CIK'], date=str(day),
                           form=sub['SUBMISSIONTYPE'], previous=offer['PREVIOUSACCESSIONNUMBER'],
                           offered=offer['TOTALOFFERINGAMOUNT'], sold=offer['TOTALAMOUNTSOLD'],
                           industry=offer['INDUSTRYGROUPTYPE'], source=link)


def sec():
    paths = re.findall(r'href="(/files/[a-z]+/data/form-d-data-sets/(20\d\dq[1-4])_d\.zip)"',
                       get(SEC).decode(), re.I)
    if not paths:
        raise ValueError('SEC index changed')
    path, quarter = max(paths, key=lambda pair: pair[1].lower())
    print('Latest published Form D quarter', quarter)
    link = url.urljoin(SEC, path)
    yield from form_d(get(link), link)


def fda():
    # California applicant address, not necessarily a manufacturing site.
    skip = 0
    while True:
        search = f'state:CA AND decision_date:[{TODAY.year-1}0101 TO {TODAY:%Y%m%d}] AND decision_code:SESE'
        query = url.urlencode(dict(search=search, limit=1000, skip=skip, sort='k_number.exact:asc'))
        page = json.loads(get(FDA+'?'+query))
        if not page['results']:
            raise ValueError('Empty FDA page')
        for r in page['results']:
            if r['decision_code'] != 'SESE' or r['state'] != 'CA' or not relevant(r['applicant'], r.get('city','')):
                continue
            k = r['k_number']
            day = dt.date.fromisoformat(r['decision_date'])
            if not re.fullmatch(r'K\d{6}', k) or day > TODAY:
                continue
            yield dict(id=k, employer=r['applicant'], location=r.get('city'), date=str(day),
                       product=r['device_name'], source=FDA+'?search=k_number:'+k)
        skip += len(page['results'])
        if skip >= page['meta']['results']['total']:
            break
        if skip >= 10000:
            raise ValueError('FDA pagination limit')


def catalogue():
    # Metadata only. An unreviewed dataset cannot supply download URLs or code.
    for row in json.loads(get('https://huggingface.co/api/datasets?search=job%20postings&limit=50&sort=lastModified&direction=-1')):
        name = row['id']
        if row.get('gated') or row.get('private') or row.get('disabled') or not re.fullmatch(r'[\w.-]+/[\w.-]+', name):
            continue
        if not re.search(r'\b(us|usa|united states|california|american)\b', (name+' '+(row.get('description') or '')).replace('_',' '), re.I):
            continue
        yield dict(id=name, revision=row.get('sha'), modified=row.get('lastModified'),
                   licences=[t for t in row.get('tags',[]) if t.startswith('license:')],
                   source='https://huggingface.co/datasets/'+name)


def inventory(meta):
    revision = meta['sha']
    if not re.fullmatch('[0-9a-f]{40}', revision):
        raise ValueError('Invalid dataset revision')
    known = {r['reference'] for r in sources()}
    for item in meta['siblings']:
        ref = item['rfilename']
        match = re.fullmatch(r'data/date=(\d{4}-\d\d-\d\d)/source=([a-z0-9_-]+)/[a-z0-9_-]+\.parquet', ref)
        if not match or not '2024-01-01' <= match[1] <= str(TODAY):
            continue
        dt.date.fromisoformat(match[1])
        yield dict(id=ref, provider=match[2], date=match[1], revision=revision, listed=ref in known,
                   source=f'https://huggingface.co/datasets/{HF}/resolve/{revision}/{ref}')


def boards(data, entry):
    import duckdb
    import tempfile
    with tempfile.NamedTemporaryFile(suffix='.parquet') as tmp:
        tmp.write(data)
        tmp.flush()
        with duckdb.connect(config={'threads':2,'memory_limit':'768MB','autoload_known_extensions':False,
                                    'autoinstall_known_extensions':False}) as db:
            rows = db.execute('''select source_slug,apply_url,locations,id,title,employment_type from read_parquet(?)
                                 where source_slug is not null''', [tmp.name]).fetchall()
    provider = entry['provider']
    leads = {}
    seen = set()
    for slug, link, places, uid, title, kind in rows:
        if not re.fullmatch('[a-zA-Z0-9_-]+', slug) or not uid or uid in seen:
            continue
        city = next((p for p in places or [] if p and LOCAL.match(p.strip())), None)
        if not city or not link or len(link)>1600:
            continue
        u = url.urlsplit(link)
        if u.scheme != 'https' or u.netloc not in HOSTS[provider] or not u.path.lower().startswith('/'+slug.lower()+'/'):
            continue
        if not uid.lower().startswith(provider+':'+slug.lower()+':'):
            continue
        seen.add(uid)
        key = provider+':'+slug.lower()
        if key not in leads:
            leads[key] = dict(id=key, provider=provider, token=slug, location=city,
                              date=entry['date'], source=entry['source'], regional_ads=0, roles={},
                              posting=u._replace(query='',fragment='').geturl())
        leads[key]['regional_ads'] += 1
        group = classify(title or '', kind)
        if group:
            counts = leads[key]['roles']
            counts[group] = counts.get(group, 0) + 1
    yield from leads.values()


def emit(folder, name, records):
    unique = {row['id']:row for row in records}
    if not unique:
        raise ValueError('No eligible evidence')
    (folder/(name+'.json')).write_text(json.dumps(dict(retrieved_at=dt.datetime.now(dt.timezone.utc).isoformat(),
                                               review_required=True, rows=list(unique.values())), ensure_ascii=False))
    print(name, len(unique), 'review records')
    return list(unique.values())


def discover(folder):
    rows = emit(folder, 'inventory', inventory(json.loads(get('https://huggingface.co/api/datasets/'+HF))))
    print('Unlisted files', sum(not row['listed'] for row in rows))
    failed = []
    for provider in sorted(HOSTS):
        try:
            items = [r for r in rows if r['provider']==provider]
            latest = max(r['date'] for r in items)
            if (TODAY-dt.date.fromisoformat(latest)).days > 10:
                raise ValueError('Stale archive')
            parts = [r for r in items if r['date']==latest]
            if len(parts) != 1:
                raise ValueError('Review multipart schema before counting')
            emit(folder, provider, (b for part in parts for b in boards(get(part['source'],480_000_000),part)))
        except Exception as exc:
            print('::error::',provider,type(exc).__name__,getattr(exc,'code',''))
            failed.append(provider)
    if failed:
        raise ValueError('Incomplete board discovery')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    providers = {'california':california,'sec':sec,'fda':fda,'catalogue':catalogue}
    parser.add_argument('source', choices=[*providers,'archives'])
    name = parser.parse_args().source
    folder = Path('review')
    folder.mkdir(exist_ok=True)
    if name == 'archives':
        discover(folder)
    else:
        emit(folder, name, providers[name]())
