"""Atlas 1.1. Public, same-site metadata only. Never run with credentials."""
import concurrent.futures as futures
import ipaddress
import json
import re
import socket
import time
from pathlib import Path
from urllib.parse import urljoin, urlsplit, urlunsplit
from urllib.robotparser import RobotFileParser

import requests
from bs4 import BeautifulSoup
from defusedxml.ElementTree import fromstring

AGENT = 'HydraStackResearch/1.1'
PANEL = json.loads(Path(__file__).with_name('panel.json').read_text())
HUB = re.compile(r'/(?:news(?:room)?|media|press(?:-releases)?|events?|conferences|awards|investors?|blog|insights|webinars|announcements|campus|resources|stories|updates|recognition)/?$',re.I)
STORY = re.compile(r'(?:award|recognition|announc|summit|event|conference|exhibit|expo\b|webinar|symposium|career.fair|partnership|partnering|acqui|release|/news|/press|/blog|investor|quarter|earning|launch|expan|/stor(?:y|ies)|appoint|/insights|/updates)',re.I)
SOCIAL = re.compile(r'https://(?:www\.)?(?:linkedin\.com/posts/[\w-]+|instagram\.com/p/[\w-]+|x\.com/[\w-]+/status/\d+|youtube\.com/(?:watch\?v=|shorts/)[\w-]+)/?$',re.ASCII)


def clean(url, site):
    p = urlsplit(url)
    host = urlsplit(site).hostname.removeprefix('www.')
    if (p.scheme != 'https' or p.netloc.lower() not in (host,'www.'+host)
        or len(url)>500 or re.search(r'[\s\\<>"\x00-\x1f]',url) or p.query
        or re.search(r'/(login|account|admin|unsubscribe|signup|register|apply|auth|cart|search|logout)(/|$)',p.path,re.I)):
        return None
    return urlunsplit(('https',p.netloc.lower(),p.path or '/','',''))


class Reader:
    def __init__(self,site):
        self.site=site
        self.rules={}
        self.last=0
        self.wait=1.6
        self.started=time.monotonic()
        self.stop=False
        self.remaining=10

    def raw(self,url):
        if self.stop or time.monotonic()-self.started>100 or self.remaining<=0:
            raise ValueError('paused')
        if not clean(url,self.site):
            raise ValueError('offsite')
        self.remaining-=1
        if not requests.utils.get_environ_proxies(url).get('https'):
            for addr in socket.getaddrinfo(urlsplit(url).hostname,443):
                if not ipaddress.ip_address(addr[4][0]).is_global:
                    raise ValueError('nonpublic')
        time.sleep(max(0,self.wait+self.last-time.monotonic()))
        self.last=time.monotonic()
        with requests.get(url,headers={'User-Agent':AGENT},allow_redirects=False,timeout=(5,10),stream=True) as res:
            if res.status_code in (401,403,429,503):
                self.stop=True
                raise ValueError('restricted')
            if res.is_redirect:
                return res.status_code,res.headers['Location']
            if res.status_code!=200:
                return res.status_code,''
            if urlsplit(url).path!='/robots.txt' and re.search('noarchive|noindex|none',res.headers.get('X-Robots-Tag',''),re.I):
                raise ValueError('excluded')
            data=bytearray()
            for part in res.iter_content(32768):
                data.extend(part)
                if len(data)>3000000 or time.monotonic()-self.started>110:
                    raise ValueError('oversize')
            return 200,bytes(data).decode('utf-8','replace')

    def page(self,url):
        for _ in range(4):
            url=clean(url,self.site)
            if not url:
                raise ValueError('offsite')
            root=urljoin(url,'/robots.txt')
            if root not in self.rules:
                code,rules=self.raw(root)
                if code not in (200,404,410) or '<html' in rules.lower():
                    self.stop=True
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
            return url,data
        raise ValueError('redirects')


def classify(s):
    if re.search(r'award(ed)? (?:a |an |the |[a-z ]{1,35})?contract|revenue recognition|award.winning',s,re.I):
        return 'news'
    for key,pattern in [('award','award|winner|honou?r|recognition'),('campus','university|career.fair|campus'),
        ('event','conference|summit|expo\\b|webinar|exhibit|/event|symposium'),
        ('finance','quarter|investor|earnings'),('partnership','partner|acqui'),('product','launch|introduc|release')]:
        if re.search(pattern,s,re.I):
            return key
    return 'news'


def inspect(url,body,site):
    soup=BeautifulSoup(body,'html.parser')
    if any(re.search('noarchive|noindex|none',m.get('content',''),re.I) for m in soup.select('meta[name=robots]')):
        raise ValueError('excluded')
    hubs,feeds,links,social=[],[],{},[]
    for a in soup.select('a[href],link[href]'):
        raw=urljoin(url,a['href']).split('#')[0]
        if SOCIAL.fullmatch(raw):
            social.append(raw)
            continue
        u=clean(raw,site)
        if not u or u.rstrip('/')==url.rstrip('/'):
            continue
        path=urlsplit(u).path
        if a.name=='link' and a.get('type') in ('application/rss+xml','application/atom+xml'):
            feeds.append(u)
            continue
        if a.name!='a' or re.search(r'\.(pdf|png|jpg|zip|mp4|svg|xml)$',path,re.I):
            continue
        if HUB.search(path):
            hubs.append(u)
        elif STORY.search(path) and len(path.rstrip('/').rsplit('/',1)[-1])>=12:
            title=' '.join(a.stripped_strings)
            if len(title)<12 or title.lower().startswith(('learn more','read more','view more')):
                title=path.rstrip('/').split('/')[-1].replace('-',' ')
            if len(title)>=12 and not re.search(r'@|https?://|[<>]',title):
                links[u]=[classify(path+' '+title),title[:165]]
    return hubs,feeds,links,social


def feed(body,site):
    rows={}
    for item in fromstring(body,forbid_dtd=True).iter():
        if item.tag.split('}')[-1] not in ('entry','item'):
            continue
        fields={v.tag.split('}')[-1]:v.get('href') or v.text or '' for v in item}
        url=clean(urljoin(site,fields.get('link','')),site)
        title=' '.join(fields.get('title','').split())
        if url and fields.get('link') and len(title)>=12 and not re.search(r'@|https?://|[<>]',title):
            rows[url]=[classify(title),title[:165]]
    return rows


def archive(body,site):
    # Old URLs only. Dates in URLs are discovery hints, never publication dates.
    links={}
    for tag in fromstring(body,forbid_dtd=True).iter():
        if tag.tag.split('}')[-1]!='loc' or not tag.text:
            continue
        u=clean(tag.text.strip(),site)
        if not u or not STORY.search(u) or not re.search(r'[/_-]202[2-5][/_-]',u):
            continue
        title=urlsplit(u).path.strip('/').split('/')[-1].replace('-',' ')
        if 12<=len(title)<=165 and not re.search(r'@|[<>]',title):
            links[u]=[classify(u),title]
        if len(links)==3:
            break
    return links


def scan(name,site,reader=Reader,weekly=False):
    client=reader(site)
    row=dict(employer=name,state='unavailable',items=[],social=[],pages=0,feeds=0)
    links,social,feeds={},[],[]
    queue=[site]
    seen=set()
    partial=False
    while queue and len(seen)<4 and not client.stop:
        target=queue.pop(0)
        if target in seen:
            continue
        seen.add(target)
        try:
            url,body=client.page(target)
            seen.add(url)
            hubs,new,items,posts=inspect(url,body,site)
            row['pages']+=1
            social.extend(posts)
            feeds.extend(new)
            links.update(items)
            queue.extend(sorted(set(hubs)-seen,key=lambda u:(classify(u)=='news',u)))
        except Exception as exc:
            partial=True
            if str(exc) in ('restricted','robots','excluded','offsite','oversize'):
                row['state']=str(exc)
    if feeds and not client.stop:
        try:
            _,body=client.page(feeds[0])
            links.update(feed(body,site))
            row['feeds']=1
        except Exception:
            partial=True
    if row['pages']:
        row['state']='partial' if partial else 'ok'
    if weekly and row['pages'] and not client.stop and client.remaining>0:
        try:
            _,body=client.page(urljoin(site,'/sitemap.xml'))
            links={**archive(body,site),**links}
        except Exception:
            partial=True
    row['social']=sorted(set(social))[:5]
    for u,(kind,title) in list(links.items())[:12]:
        row['items'].append(dict(url=u,kind=kind,title=title))
    return row

