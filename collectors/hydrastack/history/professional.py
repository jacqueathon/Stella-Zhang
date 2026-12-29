"""Read public historical vacancy metadata. Keep each source's date semantics."""
import csv
import datetime as dt
import hashlib
import io
import json
import re
import sys
import tempfile
import urllib.request as http
import zipfile
from pathlib import Path
from urllib.parse import urlsplit
from daily_history import key, LOCAL, rpc

HF = 'edwarddgao/open-apply-jobs'
REV = '94e9bfca9718d1acbce0b2c1d0c2e29c198866b2'
# Keep the original archive pinned. A later revision covers only these reviewed files.
DEC28_REV = 'dfedaa16044aa57edc7c3e80d9128c70d44ec9fd'


def revision(entry):
    return DEC28_REV if entry['observed']=='2026-12-28' else REV


JR = 'jobright-ai/Daily-H1B-Jobs-In-Tech'
KG = 'arshkon/linkedin-job-postings'
KG_HASH = '4890ecccfdbd6b7ec0e57af6012cae2e960ba74c10702f5957be365469acc7a4'
HOSTS = {'lever': {'jobs.lever.co'}, 'ashby': {'jobs.ashbyhq.com'},
         'greenhouse': {'boards.greenhouse.io','job-boards.greenhouse.io'},
         'smartrecruiters': {'jobs.smartrecruiters.com'}}
PATTERNS = [
 ('finance',r'finance|financial|fp&a|accountants?|accounting|treasury|investments?|underwriting|payroll|controller|audit(?:or|ing)?|tax|accounts (?:payable|receivable)|banking|loan officer|capital markets|credit analyst'),
 ('analytics',r'analytics?|business intelligence|(?:business|crm|data|insights?|research|product|operations|marketing|quantitative) analyst|data (?:science|scientist)|statistician|bi (?:analyst|developer)|decision science'),
 ('marketing',r'marketing|brand|public relations|social media|advertising|media (?:buyer|planner|strategist)|communications? (?:manager|director|specialist)|seo|campaigns?|copywriter|growth manager|content strateg\w*'),
 ('technology',r'software|data .{0,20}architect|technical project manager|engineer, (?:firmware|full stack|site reliability)|backend|front ?end|full ?stack|developer|machine learning|ai engineer|cybersecurity|devops|data engineer\w*|information (?:security|technology)|it (?:manager|support|specialist|engineer)|(?:cloud|systems?|network|security|platform|database|infrastructure|site reliability|embedded|firmware) (?:engineer\w*|administrator|architect)|product manager|web engineer'),
 ('operations',r'operations?|logistics|procurement|supply chain|warehouse|fulfillment|inventory|purchasing|sourcing|production (?:planner|supervisor|manager)|demand planning|distribution manager|fleet manager|property manager')
]


def classify(title, kind=''):
    if re.search(r'\b(interns?|internships?|student|new grad(?:uate)?s?|co[- ]?op|apprentice\w*|trainee|campus hire|recent grad(?:uate)?)\b',title+' '+(kind or ''),re.I):
        return None
    if re.search(r'\b(general application|counsel|account executive|talent acquisition|(?:hr|people) business partner|recruiter|quality systems engineer)\b',title,re.I):
        return None
    if re.search(r'\banalytics engineer\b', title, re.I):
        return 'analytics'
    for name, pattern in PATTERNS:
        if re.search(r'\b(?:'+pattern+r')\b', title, re.I):
            return name


# City-only labels corroborated by these employers' OC/LA listings.
def regional(name, place):
    if name in ('ICEYE US', 'TransGrid Energy') and place=='Irvine':
        return True
    if name in ('Outpost','Plug','Complex') and place=='Los Angeles':
        return True
    if place.startswith('California - '):
        place=place[13:]+', CA'
    return bool(LOCAL.match(place.removeprefix('Office - ')))


def row(name, title, places, native, url, when, kind=''):
    local = sorted(set(s.strip() for s in places if isinstance(s,str) and regional(name,s.strip())))
    if not name or not local or not title or not native or not url:
        return
    group = classify(title,kind)
    if group:
        return dict(employer=name,title=title.strip(),locations='; '.join(local),
                    native=native,url=url,reported=when,category=group)


def parquet(path, provider, state, observed):
    import duckdb
    names = {b['token'].lower():b['employer'] for b in state['boards'] if b['provider']==provider}
    with duckdb.connect(config={'threads':2,'memory_limit':'768MB','autoinstall_known_extensions':False,
                                'autoload_known_extensions':False}) as db:
        data = db.execute('''select id,source_slug,title,apply_url,locations,posted_at,employment_type
          from read_parquet(?,hive_partitioning=false)
          where lower(source_slug) in (select unnest(?))''',[str(path),list(names)]).fetchall()
    if not data:
        raise ValueError('no matching ATS boards')
    for uid,slug,title,url,places,posted,kind in data:
        if not uid.lower().startswith(provider+':'+slug.lower()+':'):
            continue
        link = urlsplit(url or '')
        if link.scheme!='https' or link.netloc not in HOSTS[provider] or not link.path.lower().startswith('/'+slug.lower()+'/'):
            continue
        when = None
        if posted:
            try:
                date = dt.datetime.fromisoformat(posted.replace('Z','+00:00')).date().isoformat()
                if '2024-01-01'<=date<=observed:
                    when=date
            except ValueError:
                pass
        yield row(names[slug.lower()],title,places or [],uid,url.split('?')[0],when,kind)


def jobright(text, names, observed):
    if 'Date Posted' not in text or 'jobright.ai/jobs/info/' not in text:
        raise ValueError('unrecognised table')
    for line in text.splitlines():
        cells=[c.strip() for c in line.strip().strip('|').split('|')]
        if len(cells)!=7:
            continue
        company=re.search(r'\[([^]]+)\]',cells[0])
        ident=re.search(r'https://jobright\.ai/jobs/info/([0-9a-f]{24})\b',cells[5])
        date=cells[6]
        if not company or not ident or not re.fullmatch(r'\d{4}-\d{2}-\d{2}', date) or not '2024-01-01' <= date <= observed:
            continue
        name=names.get(key(company[1]))
        yield row(name,cells[1],[cells[3]],ident[1],'https://jobright.ai/jobs/info/'+ident[1],date,cells[2])


def linkedin(path,names):
    with open(path,'rb') as src:
        if hashlib.file_digest(src,'sha256').hexdigest()!=KG_HASH:
            raise ValueError('archive version changed')
    with zipfile.ZipFile(path) as z, z.open('postings.csv') as f:
        for item in csv.DictReader(io.TextIOWrapper(f,encoding='utf8')):
            name=names.get(key(item['company_name']))
            if not name or not item['original_listed_time'] or not item['job_id'].isdigit():
                continue
            date=dt.datetime.fromtimestamp(float(item['original_listed_time'])/1000,dt.timezone.utc).date().isoformat()
            if date.startswith('2024-'):
                yield row(name,item['title'],[item['location']],item['job_id'],
                          'https://www.linkedin.com/jobs/view/'+item['job_id'],date,item['formatted_work_type'])


def sources():
    with Path(__file__).with_name('professional_sources.csv').open() as f:
        return list(csv.DictReader(f))


def choose(state, manifest, day):
    """One priority board and one rotating file to prevent starvation."""
    def weight(entry):
        p = entry['provider']
        return sum((10 if not b['covered'] else 1)/(1+b['covered'])**2
                   for b in state['boards'] if b['provider']==p)
    pending = [s for s in manifest if s['observed'] <= day.isoformat() and s['provider']+'/'+s['observed'] not in state['done']]
    pending.sort(key=lambda x:(-weight(x),x['observed']))
    if len(pending)<3:
        return pending
    return [pending[0],pending[1+day.toordinal()%(len(pending)-1)]]


def collect(entry, state, path):
    provider,date,ref = (entry[k] for k in ('provider','observed','reference'))
    names={key(b['employer']):b['employer'] for b in state['boards']}
    if provider=='jobright':
        rows=jobright(path.read_text(),names,date)
        rev=ref
    elif provider=='linkedin_archive':
        rows=linkedin(path,names)
        rev=KG_HASH
    else:
        rows=parquet(path,provider,state,date)
        rev=revision(entry)
    unique={r['native']:r for r in rows if r}
    return dict(**entry,revision=rev,rows=list(unique.values()))


def fetch(entry, state):
    ref=entry['reference']
    p=entry['provider']
    if p=='jobright' and re.fullmatch('[a-f0-9]{40}',ref):
        url=f'https://raw.githubusercontent.com/{JR}/{ref}/README.md'
    elif p=='linkedin_archive' and ref==KG:
        url='https://www.kaggle.com/api/v1/datasets/download/'+KG
    elif p in HOSTS and ref.startswith(f"data/date={entry['observed']}/source={p}/") and re.fullmatch(r'data/date=[0-9-]+/source=[a-z]+/[a-z0-9-]+\.parquet',ref):
        url=f'https://huggingface.co/datasets/{HF}/resolve/{revision(entry)}/{ref}'
    else:
        raise ValueError('unexpected archive')
    with tempfile.TemporaryDirectory() as folder:
        path=Path(folder)/'source'
        with http.urlopen(url,timeout=90) as src, path.open('wb') as f:
            while block:=src.read(1024*1024):
                if f.tell()+len(block)>480_000_000:
                    raise ValueError('oversized source')
                f.write(block)
        return collect(entry,state,path)


def run(save=False):
    state=rpc('professional_plan',{})
    failed=False
    selected=choose(state,sources(),dt.date.today())
    print('Selected snapshots',len(selected))
    if not selected:
        print('::notice::Manifest exhausted. Check the latest research archive inventory.')
    for entry in selected:
        try:
            batch=fetch(entry,state)
            n=rpc('record_professional',{'batch':batch}) if save else 'preview'
            print(entry['provider'],entry['observed'],'matches',len(batch['rows']),'added',n)
        except Exception as exc:
            failed=True
            print('::error::',entry['provider'],entry['observed'],type(exc).__name__,getattr(exc,'code',''))
    return int(failed)


if __name__=='__main__':
    sys.exit(run(sys.argv[1:]==['--save']))
