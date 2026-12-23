"""First-party newsroom discovery. No database credentials in this process."""
import concurrent.futures as futures
import datetime as dt
import hashlib
import json
import os
import re
import socket
import ipaddress
import time
from pathlib import Path
from urllib.parse import urljoin, urlsplit, urlunsplit
from urllib.robotparser import RobotFileParser

import requests
from bs4 import BeautifulSoup

SITES = json.loads(Path('sites.json').read_text())
AGENT = 'HydraStackResearch/1.0'
NEWS = re.compile(r'news|blog|press|media.center|release|announcement|updates?|journal|stories|insights|articles?|perspectives|whats-new|resources|/20[2-3]\d/', re.I)
SKIP = re.compile(r'/(?:tag|category|categories|author|page|topic|podcast|video|webinar|events?|jobs?|careers?)/|\.(?:jpg|pdf|png|xml|zip|mp4)$', re.I)

def clean(url, site):
    p = urlsplit(url)
    domain = urlsplit(site).hostname.removeprefix('www.')
    if (p.scheme != 'https' or p.netloc.lower() not in (domain, 'www.' + domain)
            or len(url)>650 or '\\' in url or any(c.isspace() for c in url)):
        return None
    return urlunsplit(('https',p.netloc.lower(),p.path or '/','',''))

class Reader:
    def __init__(self,site):
        self.site = site
        self.rules = {}
        self.last = 0
        self.wait = 1.5
        self.block = False
        self.started = time.monotonic()

    def raw(self,url):
        if self.block or time.monotonic()-self.started>155:
            raise ValueError('paused')
        if not clean(url,self.site):
            raise ValueError('offsite')
        for addr in ([] if requests.utils.get_environ_proxies(url).get("https") else socket.getaddrinfo(urlsplit(url).hostname,443)):
            if not ipaddress.ip_address(addr[4][0]).is_global:
                raise ValueError('nonpublic')
        time.sleep(max(0,self.wait+self.last-time.monotonic()))
        self.last=time.monotonic()
        with requests.get(url,headers={'User-Agent':AGENT},allow_redirects=False,timeout=(8,25),stream=True) as res:
            if res.status_code in (429,503):
                self.block=True
            if res.is_redirect:
                return res.status_code,res.headers['Location']
            if res.status_code!=200:
                return res.status_code,''
            if 'noarchive' in res.headers.get('X-Robots-Tag','').lower():
                raise ValueError('noarchive')
            data=bytearray()
            for part in res.iter_content(65536):
                data.extend(part)
                if len(data)>4_000_000 or time.monotonic()-self.started>160:
                    raise ValueError('size or time')
            return 200,bytes(data).decode('utf-8','replace')

    def page(self,url):
        for _ in range(4):
            url=clean(url,self.site)
            if not url:
                raise ValueError('redirect')
            root=urljoin(url,'/robots.txt')
            if root not in self.rules:
                code,rules=self.raw(root)
                if code not in (200,404,410) or '<html' in rules.lower():
                    raise ValueError('robots')
                robot=RobotFileParser()
                robot.parse(rules.splitlines())
                self.rules[root]=robot
            robot=self.rules[root]
            self.wait=max(self.wait,robot.crawl_delay(AGENT) or 0)
            if self.wait>12 or not robot.can_fetch(AGENT,url):
                raise ValueError('restricted')
            code,data=self.raw(url)
            if code in (301,302,303,307,308):
                url=urljoin(url,data)
                continue
            if code!=200:
                raise ValueError('unavailable')
            soup=BeautifulSoup(data,'html.parser')
            if any('noarchive' in m.get('content','').lower() for m in soup.select('meta[name=robots]')):
                raise ValueError('noarchive')
            return url,soup
        raise ValueError('redirects')

def links(page,site):
    url,soup=page
    hubs,items={},{}
    for a in soup.select('a[href]'):
        v=clean(urljoin(url,a['href']),site)
        if not v or v.rstrip('/')==url.rstrip('/'):
            continue
        path=urlsplit(v).path.rstrip('/')
        if not NEWS.search(path) or SKIP.search(path):
            continue
        slug=path.split('/')[-1]
        if len(slug)>=17 and (slug.count('-')>=2 or slug.count('_')>=2):
            items[v]=None
        elif re.search(r'^(?:news(room)?|press(-releases?)?|blog|updates|insights|journal|stories|announcements|news-and-events)(?:[.]html)?$',slug,re.I):
            hubs[v]=None
    return list(hubs),list(items)

def publication(soup):
    for m in soup.select('meta[property="article:published_time"],meta[itemprop=datePublished],meta[name=pubdate]'):
        if m.get('content'):
            return m['content'][:10]
    for script in soup.select('script[type="application/ld+json"]'):
        hit=re.search(r'"datePublished"\s*:\s*"(\d{4}-\d\d-\d\d)',script.get_text())
        if hit:
            return hit[1]
    tag=soup.select_one('time[datetime]')
    if tag and re.match(r'^20\d\d-\d\d-\d\d',tag['datetime']):
        return tag['datetime'][:10]
    for v in list(soup.h1.find_all_next(string=True,limit=55)):
        if v.parent.name in ('script','style','noscript'):continue
        for fmt in ('%b %d, %Y','%B %d, %Y','%m.%d.%Y','%d %B %Y'):
            try:
                return dt.datetime.strptime(v.strip(),fmt).date().isoformat()
            except ValueError:
                pass
    raise ValueError('date')

def extract(name,url,s):
    specific={'PlayStation Global':'.post-single__content','Tenant Inc.':'.elements--blog--body',
              'Viant Technology':'.post-content-press-release','Naughty Dog':'main.blog-entry_container .body','True Anomaly':'.article-rich-text-block',
              'Applied Intuition':'[data-blog-body]','RCLCO':'.vc_col-sm-8 .wpb_text_column'}
    selector=specific.get(name)
    if name=='True Anomaly' and not s.h1 and s.select_one('.article-rich-text-block'):
        meta=s.select_one('meta[property="og:title"]')
        if meta and meta.get('content'):
            heading=s.new_tag('h1')
            heading.string=meta['content']
            s.select_one('.section-news-post').insert(0,heading)
    if not s.h1 or (len(s.select('article'))>1 and (not selector or not s.select_one(selector))):
        raise ValueError('index')
    title=' '.join(s.h1.stripped_strings)
    pub=dt.date.fromisoformat(publication(s))
    if not 12<=len(title)<=450 or not dt.date(2024,1,1)<=pub<=dt.datetime.now(dt.timezone.utc).date():
        raise ValueError('metadata')
    for x in s.select('aside,nav,footer,form,script,style,.related-posts,.newsletter,.social-share,.share-buttons'):
        x.decompose()
    blocks=[]
    for sel in (selector or '[data-blog-body]','.article-rt','.blog-post__body','.article-body','.news-detail-block',
                'article .sqs-html-content','[itemprop=articleBody]','.entry-content','.post-content',
                '.press_release_body','.blog_content','.insight_body_content_wrapper','.w-richtext','article','.post-body','.article-content'):
        blocks=s.select(sel)
        if blocks:break
    if not blocks or (len(blocks)>1 and sel=='.w-richtext'):
        raise ValueError('container')
    lines=[]
    if name in ('Applied Intuition','DoorDash'):
        lead=s.select_one('p' if name=='Applied Intuition' else 'main p')
        if lead and not any(lead in b.descendants for b in blocks):
            lines.append(' '.join(lead.stripped_strings))
    for b in blocks:
        for p in b.select('p,h2,h3,h4,li,blockquote,td'):
            if p.find_parent(['li','blockquote','td']):continue
            line=' '.join(p.get_text(' ',strip=True).split())
            if re.match(r'^(media contacts?|press contacts?|media inquiries|trial includes|30-day trial includes|Get a trial camera)\b',line,re.I):
                break
            if len(line)>1 and line!=title and not re.search(r'\S+@\S+\.\S+',line):
                lines.append(line)
    body='\n'.join(lines)
    if (not 800<=len(body)<=60000 or len(set(lines))<3 or body.count('�') or
        re.search(r'subscribe to (?:read|continue|unlock)|sign in to read|enable javascript|verify you are human',body,re.I)):
        raise ValueError('quality')
    return dict(name=name,url=url,title=title,published=str(pub),body=body,sha=hashlib.sha256(body.encode()).hexdigest())

def discover(name,known):
    site=SITES[name]
    reader=Reader(site)
    hubs,items=links(reader.page(site),site)
    for hub in hubs[:2]:
        if len(items)>=8:break
        try:items.extend(links(reader.page(hub),site)[1])
        except Exception:continue
    choices=[v for v in dict.fromkeys(items) if v.rstrip('/') not in known]
    # Keep recent items first, rotate older candidates past hard failures.
    if len(choices)>5:
        i=dt.date.today().toordinal()%(len(choices)-2)
        tail=choices[2:]
        choices=choices[:2]+tail[i:]+tail[:i]
    for v in choices[:5]:
        try:
            url,s=reader.page(v)
            if url.rstrip('/') not in known:
                return extract(name,url,s),'accepted'
        except Exception:continue
    return None,'unusable' if choices else ('known' if items else 'no_links')

def main():
    inventory=json.loads(Path('inventory.json').read_text())
    registered={r['name']:{v.rstrip('/') for v in r['urls']} for r in inventory}
    names=sorted(registered.keys() & SITES.keys(),key=lambda n:(len(registered[n]),n))
    if not names:raise SystemExit('No configured employers')
    results=[]
    counts={'unmapped':len(registered.keys()-SITES.keys())}
    with futures.ThreadPoolExecutor(10) as pool:
        tasks={pool.submit(discover,n,registered[n]):n for n in names}
        for task in futures.as_completed(tasks):
            try:item,state=task.result()
            except Exception:item,state=None,'unavailable'
            counts[state]=counts.get(state,0)+1
            if item:results.append(item)
            print(tasks[task],state,flush=True)
    Path('candidates.json').write_text(json.dumps(results))
    print('Employers checked',len(names),counts)
    if counts.get('unavailable',0)==len(names):raise SystemExit('No sources reachable')

if __name__=='__main__':main()
