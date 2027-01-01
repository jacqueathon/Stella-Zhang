"""V4.2 workers share a PostgreSQL queue. Production and external search disabled."""
import re,json,sys,os,time,uuid,hashlib,datetime as dt,unicodedata,threading
from pathlib import Path
from urllib.parse import urlsplit
import psycopg
from psycopg.types.json import Jsonb as J
from psycopg.rows import dict_row
from sources import canonical,normal,fetch,discover
TODAY=dt.date.today()
DAYS={'recruiter':30,'manager':45,'employment':90,'education':180,'signal':7}
WEIGHTS={'jobs':1,'msba':8,'gap':12,'oc':10,'la':6,'socal':3,'uci':6,'sponsor':3,'new_h1b':2,'recent':4,'missing':3}
def priority(f,w=WEIGHTS):
    return round(sum(min(f.get(k,0) or 0,40 if k=='jobs' else 10)*v for k,v in w.items()))
def key(v):
    return ' '.join(unicodedata.normalize('NFKC',v).casefold().split())
def digest(v):
    return hashlib.sha256(json.dumps(v,sort_keys=True,ensure_ascii=False).encode()).hexdigest()
def classify(title):
    for pattern,name in [('recruit|talent acquisition','Talent acquisition'),('talent|people|human resources|workforce','HR'),('product|consumer experience|enterprise experience','Product'),('commerce|marketing|growth|commercial|creative|brand|communications|sales|partnership','Marketing'),('data|analyst|machine learning|AI\\b','Analytics'),('finance|financial|investment|advisor|portfolio|wealth|payroll|client relationship','Finance'),('supply chain|allocation','Supply chain'),('operat|deployment|launch|manufactur|implementation|production','Operations'),('architecture|engineering|engineer|technology|software|structures|propulsion|avionics|dynamics','Technology')]:
        if re.search(pattern,title,re.I):return name
    return 'Strategy' if re.search('strategy|transformation|CEO|president|executive|founder|general manager',title,re.I) else 'Other'
def assess(company,r,checks,jobs):
    src=r['sources'];name=r['name'];title=r['title'];city=r.get('city','');degree=r.get('degree','')
    if not src or any(not s['url'].startswith('https://') or not urlsplit(s['url']).hostname or 'linkedin.com' in urlsplit(s['url']).netloc for s in src):raise ValueError('missing public evidence')
    dated=[dt.date.fromisoformat(s['published']) for s in src if s.get('published')]
    fresh=[s for s in src if s.get('published') and 0<=(TODAY-dt.date.fromisoformat(s['published'])).days<=365 and s.get('match') and not s.get('broken')]
    independent=len({s['publisher'] for s in fresh})>1 and any(s.get('independent') for s in fresh)
    conflict=bool(r.get('conflict') or any(s.get('contradiction') for s in src))
    age='Recent' if fresh else 'Historical' if dated else 'Undated'
    dep=classify(title)
    lvl='Executive' if re.search(r'\b(?:[A-Z]*VP|Chief|President|CEO|Founder)\b',title,re.I) else 'Director' if re.search('director|head of',title,re.I) else 'Manager' if 'manager' in title.lower() else 'Practitioner'
    linked={canonical(checks.get(s['url'],{}).get('links',{}).get(name)) for s in src}-{None}
    if any(url in checks.get('disputed',set()) for url in linked):linked=set()
    source=next((s['url'] for s in src if name in checks.get(s['url'],{}).get('links',{})),'')
    link=next(iter(linked)) if len(linked)==1 else ''
    verified=independent and not conflict
    target=dep=='Talent acquisition' or r.get('selection') or degree or lvl in ['Manager','Practitioner'] and dep not in ['Technology','Other']
    manual=bool(link)
    status='conflict' if conflict else 'verified' if verified else 'pending' if manual else 'outdated' if age=='Historical' else 'partial'
    school='Yes' if degree and r.get('completion') else 'Study only' if degree else 'Unknown'
    confidence='High' if verified else 'Medium' if not conflict and (fresh or len(src)>1) else 'Low'
    region=city in ['Irvine','Torrance','Los Angeles','Orange County']
    hiring='Historical selection evidence' if r.get('selection') else 'Unknown'
    role='Recruiter' if dep=='Talent acquisition' else lvl
    score=(20 if dep!='Other' else 0)+(15 if school=='Yes' else 0)+(10 if region else 0)+(15 if verified else 8 if fresh else 3)+(10 if verified else 4 if fresh else 0)+(5 if link else 0)+(15 if dep=='Talent acquisition' else 0)
    check='Employment is corroborated. Personally match the LinkedIn profile to this person and employer.' if verified else 'Resolve the contradictory employer or role evidence.' if conflict else 'Check current employment and the exact role. '+('The evidence is historical.' if age=='Historical' else 'The source has no reliable publication date.' if not fresh else 'A second independent, dated confirmation is missing.')
    if dep=='Talent acquisition':check+=' Confirm recruiting scope.'
    a=dict(identity=confidence,employment=confidence,authority=hiring,university=school,department=dep,geography=city or 'Unknown',accessibility='Attributed profile' if link else 'Public source',freshness=age,personal='No user context',active='Unknown')
    urls=[s['url'] for s in src]+['','']
    return dict(Name=name,Employer=company,Title=title,City=city,University='UCI' if degree else '',Degree=degree,UCI=school,Merage='Unknown',
      Department=dep,Seniority=lvl,Classification=role,Specialization=title,Confidence=confidence,Freshness=age,Score=score,Assessments=a,Origin='V4.2',
      ProfileSource=source if link else '',ProfileStatus='Attributed, manual check needed' if link else 'Missing',Primary=urls[0],Secondary=urls[1],Additional=urls[2],LinkedIn=link,Published=src[0].get('published') or 'Undated',Latest=str(max(dated)) if dated else 'Undated',Checked=str(TODAY),
      Evidence=r.get('note') or f"{len(src)} public source(s) report the role. {len(set(s['publisher'] for s in fresh))} distinct dated publisher(s) within one year.",
      Source=urlsplit(urls[0]).hostname,Question=check if manual else '',Jobs=sorted([j for j in jobs if j['name']==company],key=lambda j:classify(j['title'])!=dep)[:4],
      Recruitment='Reported recruiter' if dep=='Talent acquisition' else 'Unknown',**{'Hiring manager':hiring,'Career functions':dep}),status,manual
def connect():
    dsn=os.environ['NET42_DSN']
    cfg=psycopg.conninfo.conninfo_to_dict(dsn)
    if not (cfg.get('host')=='127.0.0.1' and cfg.get('dbname') in ('lab','preview')):
        ref=os.getenv('NET42_DEV_REF','')
        if not re.fullmatch('[a-z]{20}',ref) or ref=='ifjnbaphheuhunpvyqvk' or cfg.get('host')!='db.'+ref+'.supabase.co' or cfg.get('user')!='net42_worker' or cfg.get('sslmode')!='verify-full' or set(cfg)-{'host','port','user','password','dbname','sslmode','sslrootcert'}:raise RuntimeError('not an approved development connection')
    return psycopg.connect(dsn,autocommit=True,row_factory=dict_row,connect_timeout=8)
def claim(db,worker,kinds):
    with db.transaction():
        db.execute("update net42.work set state='failed',failure='lease expired' where state='busy' and lease<=now() and tries>=4")
        return db.execute("""with candidate as (select id from net42.work where kind=any(%s) and due<=now() and tries<4 and
          (state='ready' or (state='busy' and lease<=now())) order by priority desc,due,id for update skip locked limit 1)
          update net42.work w set worker=%s,state='busy',heartbeat=now(),lease=now()+interval '3 minutes',tries=tries+1 from candidate where w.id=candidate.id returning w.*""",(kinds,worker)).fetchone()
def beat(db,t):
    return db.execute("""update net42.work set heartbeat=now(),lease=now()+interval '3 minutes' where id=%s and worker=%s and state='busy' and lease>clock_timestamp()""",(t['id'],t['worker'])).rowcount
def finish(db,t,cp,err=None):
    state=('failed' if t['tries']>=4 else 'ready') if err else 'done'
    if not db.execute("""update net42.work set checkpoint=%s,state=%s,failure=%s,finished=case when %s::text='done' then now() end,
      due=now()+make_interval(secs=>%s),lease=null where id=%s and worker=%s and state='busy' and lease>clock_timestamp()""",(J(cp),state,err,state,30*2**t['tries'],t['id'],t['worker'])).rowcount:raise RuntimeError('lost lease')
def ingest(db,p,checks,jobs):
    company=p['name'];metrics={'observed':len(p['leads']),'inserted':0,'existing':0,'evidence':0}
    for r in p['leads']:
        card,status,manual=assess(company,r,checks,jobs)
        # Same source and identity fingerprint only. Names alone never merge people.
        pid='P'+digest([key(company),key(r['name']),r['sources'][0]['url'],key(r['title'])])[:20]
        days=DAYS['recruiter'] if card['Department']=='Talent acquisition' else DAYS['manager'] if r.get('selection') else DAYS['employment']
        new=db.execute("""insert into net42.people(id,card,status,refresh_at) values(%s,%s,%s,current_date+%s) on conflict do nothing returning id""",(pid,J(card),status,days)).fetchone()
        metrics['inserted' if new else 'existing']+=1
        if not new and card['LinkedIn']:
            # A first attributable link may promote a previously unassigned research lead.
            locked=db.execute("""select card from net42.people where id=%s and version=1 and publication='hold'
                and card->>'LinkedIn'='' and not exists(select from net42.queue where person=%s)
                and not exists(select from net42.work where person=%s and state='busy') for update""",(pid,pid,pid)).fetchone()
            if locked:
                db.execute("insert into net42.history(person,version,card) values(%s,1,%s)",(pid,J(locked['card'])))
                db.execute("update net42.people set card=%s,status=%s,version=2,updated=now(),refresh_at=current_date+%s where id=%s",(J(card),status,days,pid))
                db.execute("update net42.work set state='done',finished=now() where person=%s and kind='profile research' and state='ready'",(pid,))
                new=True
        for s in r['sources']:
            metrics['evidence']+=db.execute("""insert into net42.evidence values(%s,%s,%s,current_date,%s,%s,false) on conflict do nothing""",(pid,s['url'],s['publisher'],s['published'] or None,J(dict(Name=r['name'],Employer=company,Title=r['title'],LinkedIn=card['LinkedIn'] if s['url']==card['ProfileSource'] else None,aligned=s['match'],independent=s['independent'],check=checks.get(s['url'],{}).get('state','web only'))))).rowcount
        if new and not card['LinkedIn']:
            db.execute("insert into net42.work(company,person,kind,priority) values(%s,%s,'profile research',%s) on conflict do nothing",(company,pid,card['Score']+20 if manual or card['Department']=='Talent acquisition' else card['Score']))
        if new and manual:db.execute("insert into net42.queue(person,priority) values(%s,%s)",(pid,800+card['Score']))
        if new and not manual and card['LinkedIn'] and status!='verified':
            db.execute("insert into net42.work(company,person,kind,priority) values(%s,%s,'cross-check',%s) on conflict do nothing",(company,pid,card['Score']))
    return metrics
def run_packets(home):
    (home/'checkpoints').mkdir(exist_ok=True)
    packets=json.loads((home/'packets.json').read_text(encoding='utf8'))
    jobs=json.loads((home/'jobs.json').read_text(encoding='utf8'))
    checks={v['url']:v for v in [json.loads(f.read_text()) for f in (home/'checks').glob('*.json')]}
    for f in (home/'attribution').glob('*.json'):
        v=json.loads(f.read_text())
        if v.get('state')=='ok':checks.setdefault(v['url'],{}).setdefault('links',{}).update(v['links'])
    owners={}
    for v in checks.values():
        for name,url in v.get('links',{}).items():owners.setdefault(url,set()).add(key(name))
    checks['disputed']={u for u,names in owners.items() if len(names)>1}
    worker='local-'+str(uuid.uuid4())
    with connect() as db:
        for p in packets:
            fingerprint=digest([p,[(s['url'],checks.get(s['url'],{}).get('links',{})) for r in p['leads'] for s in r['sources']]])
            data=dict(jobs=p['jobs'],msba=sum(j['name']==p['name'] and classify(j['title']) in ['Finance','Analytics','Product','Marketing'] for j in jobs),gap=1)
            db.execute("""insert into net42.work(company,kind,priority,checkpoint) select %s,'packet',%s,%s where not exists(select from net42.work where company=%s and kind='packet' and checkpoint->>'fingerprint'=%s and state='done') on conflict do nothing""",(p['name'],priority(data),J(dict(fingerprint=fingerprint)),p['name'],fingerprint))
        while t:=claim(db,worker,['packet']):
            p=next(e for e in packets if e['name']==t['company'])
            try:
                with db.transaction():
                    if not beat(db,t):raise RuntimeError('lease')
                    cp={**t['checkpoint'],**ingest(db,p,checks,jobs),'employer':p['name'],'opened':len(p['opened']),'failed':len(p['fail'])}
                    finish(db,t,cp)
            except Exception as ex:
                finish(db,t,t['checkpoint'],type(ex).__name__);raise
        for item in db.execute("select checkpoint from net42.work where kind='packet' and state='done' order by id"):
            cp=item['checkpoint'];idx=next(p['idx'] for p in packets if p['name']==cp['employer'])
            path=home/'checkpoints'/f'{idx:02}.json'
            tmp=path.with_suffix('.'+worker+'.tmp')
            tmp.write_text(json.dumps(cp));tmp.replace(path)
if __name__=='__main__' and len(sys.argv)>1 and sys.argv[1]=='packets':run_packets(Path(sys.argv[2]))
def refresh(db,t):
    url=t['checkpoint']['url']
    s=db.execute('select * from net42.sources where allowed and url=%s and company=%s',(url,t['company'])).fetchone()
    if not s:raise ValueError('permission revoked')
    doc,body,links,n=fetch(url,{s['url']})
    proposals=set(discover(doc))
    from attribution import attribute
    profiles=attribute(doc,t['company'],[dict(name=n,title=v) for n,v in proposals]) if proposals else {}
    with db.transaction():
        if not beat(db,t):raise RuntimeError('lease expired')
        for name,title in proposals:
            db.execute("""insert into net42.proposals(company,name,title,url,attributed_url)
              select %s,%s,%s,%s,%s where not exists(select from net42.people where lower(card->>'Name')=lower(%s) and lower(card->>'Employer')=lower(%s))
              on conflict do nothing""",(t['company'],name,title,url,profiles.get(name),name,t['company']))
        db.execute("insert into net42.observations(work_id,url,result,bytes) values(%s,%s,'ok',%s) on conflict do nothing",(t['id'],url,n))
        db.execute("update net42.sources set result='ok',checked=now(),next_due=now()+interval '1 day' where url=%s",(url,))
        for row in db.execute("""select p.id,p.card from net42.people p join net42.evidence e on p.id=e.person where e.url=%s and p.status<>'rejected'""",(url,)).fetchall():
            if normal(row['card']['Name']) not in body or normal(row['card'].get('Title','')) not in body:
                db.execute("insert into net42.work(company,person,kind,priority) values(%s,%s,'cross-check',50) on conflict do nothing",(t['company'],row['id']))
        finish(db,t,dict(url=url,bytes=n,proposals=len(proposals)))
def scan(limit=10):
    worker='source-'+str(uuid.uuid4())
    with connect() as db:
        db.execute("select net42.worker_setup()")
        kinds=['source:'+r['url'] for r in db.execute("select url from net42.sources where allowed")]
        for _ in range(max(0,min(limit,50))):
            task=claim(db,worker,kinds)
            if not task:break
            stop=threading.Event()
            def renew():
                with connect() as beatdb:
                    while not stop.wait(45):
                        if not beat(beatdb,task):break
            thread=threading.Thread(target=renew,daemon=True);thread.start()
            try:
                # Coordinate requests to the same host across the two worker types.
                host=urlsplit(task['checkpoint']['url']).hostname
                with db.transaction():
                    db.execute('select pg_advisory_xact_lock(hashtextextended(%s,99))',(host,))
                    if not db.execute("select 1 from net42.work where id=%s and worker=%s and lease>clock_timestamp()",(task['id'],worker)).fetchone():raise RuntimeError('lost lease')
                    refresh(db,task)
                    time.sleep(3)
            except Exception as ex:
                reason=str(getattr(ex,'code',None) or type(ex).__name__)
                with db.transaction():
                    finish(db,task,task['checkpoint'],reason)
                    db.execute("update net42.sources set result=%s,checked=now(),next_due=now()+interval '1 day' where url=%s",(reason,task['checkpoint']['url']))
                    if reason in ['429','403','404','ValueError']:
                        db.execute("update net42.work set state='failed' where id=%s",(task['id'],))
            finally:stop.set();thread.join(timeout=2)
if __name__=='__main__' and sys.argv[1:2]==['scan']:scan(int(os.getenv('NET42_LIMIT','10')))
