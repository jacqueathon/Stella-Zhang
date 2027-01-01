"""Public HTML only. Exact approved URLs, DNS safety, no credentials or redirects."""
import sys,re,time,socket,ipaddress,json
from pathlib import Path
from urllib.parse import urlsplit
from urllib.robotparser import RobotFileParser
from urllib.request import build_opener,Request,ProxyHandler
from urllib.error import HTTPError,URLError
from bs4 import BeautifulSoup
ROOT=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(ROOT/'collectors'/d) for d in ('networking_v2','directory')]
from fetch_pages import _permitted,AGENT,NoRedirect
from profile_links import canonical,normal
from leadership import name_ok
SAFE=re.compile(r'[a-z0-9.-]+\.[a-z]{2,}',re.I)
def validate(url,allowed):
    a=urlsplit(url)
    if url not in allowed or a.scheme!='https' or not SAFE.fullmatch(a.netloc) or re.search(r'(^|\.)(linkedin\.com|lnkd\.in|localhost|google\.com)$',a.netloc,re.I):
        raise ValueError('unapproved')
    if any(not ipaddress.ip_address(ip[4][0]).is_global for ip in socket.getaddrinfo(a.hostname,443)):
        raise ValueError('private address')
    return a.netloc
def fetch(url,allowed):
    host=validate(url,allowed)
    robots='https://'+host+'/robots.txt'
    used=0
    def get(s,types):
        nonlocal used
        for i in range(3):
            try:
                with build_opener(ProxyHandler({}),NoRedirect()).open(Request(s,headers={'User-Agent':AGENT,'Accept':types}),timeout=9) as response:
                    if response.headers.get_content_type() not in types.split(','):raise ValueError('type')
                    data=response.read(3000001);used+=len(data)
                    if len(data)>3000000:raise ValueError('size')
                    return data.decode(response.headers.get_content_charset() or 'utf-8',errors='replace')
            except HTTPError as ex:
                if ex.code not in (500,502,503,504) or i==2:raise
            except (URLError,TimeoutError):
                if i==2:raise
            time.sleep(3*2**i)
    rules=RobotFileParser()
    try:rules.parse(get(robots,'text/plain').splitlines())
    except HTTPError as ex:
        if ex.code!=404:raise
        rules.parse([])
    if not _permitted(rules,url):raise ValueError('robots')
    rate=rules.request_rate(AGENT)
    time.sleep(max(2,rules.crawl_delay(AGENT) or 0,rate.seconds if rate else 0))
    html=get(url,'text/html,application/xhtml+xml')
    doc=BeautifulSoup(html,'html.parser')
    if doc.find('meta',attrs={'name':re.compile('robots',re.I),'content':re.compile('noindex|noarchive|nosnippet',re.I)}):raise ValueError('no archive')
    for tag in doc.select('script,style,nav,footer,form,noscript,svg'):tag.decompose()
    # Only explicit full-name anchors are attributed. Never fetch a profile.
    links={}
    for tag in doc.select('a[href]'):
        profile=canonical(tag['href']);label=normal(tag.get_text(' ',strip=True))
        if profile and label:links.setdefault(label,set()).add(profile)
    text=normal(doc.get_text(' ',strip=True))
    return doc,text,links,used
def discover(doc):
    # Proposals require a second pass. Adjacency alone never verifies a claim.
    for node in doc.select('h2,h3,h4,h5,strong'):
        name=' '.join(node.stripped_strings)
        nxt=node.find_next_sibling()
        if not name_ok(name) or not nxt:continue
        title=' '.join(nxt.stripped_strings)
        if 4<len(title)<100 and not re.search(r'[@<>!?]|https:|\b(former|previously|retired)\b',title,re.I) and re.search(r'\b(manager|analyst|recruiter|talent acquisition|specialist|planner|strategist|advisor|director|scientist|coordinator)\b',title,re.I):
            yield name,title
def check(data,home):
    from concurrent.futures import ThreadPoolExecutor
    from collections import defaultdict
    todo=defaultdict(dict)
    for e in data:
        for person in e['leads']:
            for s in person['sources']:
                u=s['url'];h=urlsplit(u).netloc
                if not h or h.endswith(('sec.gov','xing.com','bizprofile.net','sunbiz.org')) or '.pdf' in u or '/pdf' in u:continue
                todo[h].setdefault(u,[]).append(person['name'])
    def run(item):
        h,urls=item
        for url,names in urls.items():
            path=home/(h+'-'+str(list(urls).index(url))+'.json')
            if path.exists() and json.loads(path.read_text())['url']==url and time.time()-path.stat().st_mtime<86400:continue
            record={'url':url}
            try:
                doc,body,links,n=fetch(url,set(urls))
                record.update(state='ok',size=n,names=[v for v in names if normal(v) in body],
                  links={v:next(iter(links[normal(v)])) for v in names if len(links.get(normal(v),[]))==1},proposals=list(discover(doc)))
            except Exception as ex:record.update(state=str(getattr(ex,'code',None) or (ex if isinstance(ex,ValueError) else type(ex).__name__))[:35])
            path.with_suffix('.tmp').write_text(json.dumps(record));path.with_suffix('.tmp').replace(path)
            if record['state']=='429':break
            time.sleep(3)
    home.mkdir(exist_ok=True)
    with ThreadPoolExecutor(3) as pool:list(pool.map(run,todo.items()))
if __name__=='__main__':
    home=Path(sys.argv[1])
    check(json.loads((home/'packets.json').read_text(encoding='utf8')),home/'checks')
