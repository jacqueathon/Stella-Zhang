"""Offline, read-only review of supplementary leads. No production credentials."""
import csv
from collections import defaultdict
from datetime import date, datetime, timezone
import hashlib
import io
import json
from pathlib import Path
import re
import sys
from urllib.parse import urlsplit
import zipfile

LUKE = 'lukebarousse/data_jobs'
KAG = 'arshkon/linkedin-job-postings'
PINS = {
    LUKE: '4f8365f86ac184fc6b212e1f30f754087b3fd2ae55a6606cac8356b77c679d97',
    KAG: 'f0cf1c6f4e2c61a3340bb0b688481817a88df0023e39997098ad3436de67dce1',
    'companies': '8d96579213505d2f3312ff19216a30c00456849b53feaad79379343f381cddac',
}
# Host shown in the snapshot, never a claim of direct verification.
HOSTS = {
    'Rivian': 'careers.rivian.com', 'Disney / Disneyland Resort': 'jobs.disneycareers.com',
    'AbbVie / Allergan Aesthetics': 'careers.abbvie.com', 'Ingram Micro': 'careers.ingrammicro.com',
    'PIMCO': 'pimco.wd1.myworkdayjobs.com', 'Pacific Life': 'pacificlife.wd1.myworkdayjobs.com',
    'Edwards Lifesciences': 'edwards.wd5.myworkdayjobs.com'
}
REMOTE = re.compile(r'\b(remote|telecommut\w*|virtual|work from home|wfh|nationwide)\b',re.I)


def norm(x):
    return re.sub('[^a-z0-9]', '', (x or '').lower())


def quarter(day):
    return day.replace(month=3*((day.month-1)//3)+1, day=1).isoformat()


def csv_zip(path):
    with zipfile.ZipFile(path) as z:
        if len(z.namelist()) != 1:
            raise ValueError('Use the single-file export')
        with z.open(z.namelist()[0]) as raw:
            yield from csv.DictReader(io.TextIOWrapper(raw, encoding='utf-8-sig', newline=''))


def check(row, fact, companies, aliases, cities):
    analytics = fact['source'] == LUKE
    title = row['job_title' if analytics else 'title'] or ''
    place = (row['job_location' if analytics else 'location'] or '').strip()
    employer = fact['employer']
    if (aliases.get(norm(row['company_name'])) != employer or place != fact['place']
            or place.split(',')[0].casefold() not in cities
            or not re.fullmatch(r'[^,;]+, (CA|California)', place, re.I) or len(norm(title)) < 3):
        return 'mismatch'
    if analytics:
        day = datetime.fromisoformat(str(row['job_posted_date'])).date()
        if row['job_country'] != 'United States' or str(row['job_work_from_home']).lower() != 'false':
            return 'remote'
        outcome = 'observation'
    else:
        identifier = fact['identity_key']
        company = companies.get(row['company_id'].removesuffix('.0'))
        if (not company or aliases.get(norm(company)) != employer or row['job_id'] != identifier
                or not re.fullmatch(r'https://www\.linkedin\.com/jobs/view/'+re.escape(identifier)+r'/?(?:\?.*)?',
                                    row['job_posting_url'])):
            return 'mismatch'
        stamp = int(row['original_listed_time'].removesuffix('.0'))
        day = datetime.fromtimestamp(stamp/1000,timezone.utc).date()
        if stamp > int(row['listed_time'].removesuffix('.0')):
            return 'mismatch'
        if row['remote_allowed'] in ('1','1.0','True'):
            return 'remote'
        link = urlsplit(row['application_url'])
        outcome = 'linked' if (link.scheme == 'https' and link.hostname
            and link.hostname == HOSTS.get(employer) and len(link.path)>1) else 'indirect'
    if day.isoformat()!=fact['reported'] or quarter(day)!=fact['q']:
        return 'mismatch'
    if REMOTE.search(title):
        return 'remote'
    if re.search(r'(\.\.\.|…)\s*$',title):
        return 'truncated'
    return outcome


def review(folder):
    import pyarrow.parquet as pq
    def read(name):
        return json.loads((folder/(name+'.json')).read_text())
    files = {LUKE:'luke.parquet', KAG:'full.zip', 'companies':'companies.zip'}
    for source, filename in files.items():
        with (folder/filename).open('rb') as f:
            if hashlib.file_digest(f,'sha256').hexdigest()!=PINS[source]:
                raise ValueError('Unrecognised snapshot '+source)
    cities = {x.casefold() for x in read('cities')}
    aliases = {}
    for target in read('targets'):
        for alias in target['aliases']:
            if aliases.setdefault(alias,target['name'])!=target['name']:
                raise ValueError('Ambiguous employer')
    facts = {}
    for f in read('gaps'):
        key = f['source'], f['identity_key']
        if key in facts or f['source'] not in (LUKE,KAG) or f['file_sha']!=PINS[f['source']]:
            raise ValueError('Duplicate or unexpected reference')
        facts[key] = f
    known = {r['native'] for r in read('vault')}
    companies = {r['company_id']:r['name'] for r in csv_zip(folder/files['companies'])}
    matched = defaultdict(list)
    for r in csv_zip(folder/files[KAG]):
        key = KAG,r['job_id']
        if key in facts:
            matched[key].append(r)
    cols = ['company_name','job_posted_date','job_location','job_title','job_country','job_work_from_home','job_via']
    for batch in pq.ParquetFile(folder/files[LUKE]).iter_batches(columns=cols,batch_size=10000):
        for r in batch.to_pylist():
            name = aliases.get(norm(r['company_name']))
            if not name:
                continue
            basis = '|'.join([name,str(r['job_posted_date'])[:10],norm(r['job_location']),norm(r['job_title'])])
            key = LUKE,hashlib.sha256(basis.encode()).hexdigest()
            if key in facts:
                matched[key].append(r)
    groups = defaultdict(list)
    for key,f in facts.items():
        rows = matched[key]
        flags = {check(r,f,companies,aliases,cities) for r in rows}
        state = next(iter(flags)) if len(flags)==1 else 'mismatch'
        if key[0]==KAG and key[1] in known:
            state = 'duplicate'
        groups[f['employer'],f['q']].append((f,state,rows))
    result = []
    for (employer,q),items in sorted(groups.items()):
        counts = {k:sum(state==k for _,state,_ in items)
                  for k in ['linked','indirect','observation','remote','truncated','mismatch','duplicate']}
        usable = [(f,rows[0]) for f,state,rows in items if state in ('linked','indirect','observation')]
        days = {f['reported'] for f,_ in usable}
        titles = {norm(r.get('job_title',r.get('title'))) for _,r in usable}
        status = ('Employer link' if counts['linked'] else 'Archive ID' if counts['indirect']
                  else 'Repeated signal' if len(days)>=2 and len(titles)>=2
                  else 'Limited signal' if usable else 'Hold')
        result.append(dict(employer=employer,q=q,records=len(items),status=status,
                           days=len(days),titles=len(titles),**counts))
    return result


if __name__ == '__main__':
    print(json.dumps(review(Path(sys.argv[1])),indent=2))
