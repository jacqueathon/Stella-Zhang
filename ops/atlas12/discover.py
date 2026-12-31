"""Independent metadata discovery. No secrets, user inputs or direct social requests."""
import datetime as dt
import email.utils
import json
import os
import re
import sys
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from zoneinfo import ZoneInfo

ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT.parent/'atlas11'))
from collect import Reader, PANEL, BeautifulSoup, clean, fromstring

ROUTES=json.loads((ROOT/'routes.json').read_text())
TODAY=dt.datetime.now(ZoneInfo('America/Los_Angeles')).date()
AMBIGUOUS={'Vast','Plug','Complex','Reformation','Outpost','Point B','RPA','AXS','FIGS','Compa','Olsson','Reddit','Twitch'}
HINTS={'Plug':'plug motors|plug ev|electric vehicle auction','Vast':'haven-1|vast space|space station',
       'RPA':'rpa advertising|rubin postae?r','AXS':'axs tickets|axs ticketing|axs.com',
       'CX2':'electronic warfare|cx2.com','FIGS':'wearfigs|figs scrubs|figs, inc',
       'Reddit':'reddit, inc|reddit inc|reddit announces','Twitch':'twitchcon|twitch interactive|twitch announces',
       'Reformation':'reformation fashion|reformation clothing','Complex':'complex networks|complexcon',
       'Compa':'compa and mercer|compensation|compa.ai','Olsson':'olsson associates|olsson engineering',
       'Point B':'point b consulting|point b, inc','Outpost':'outpost space|outpost technologies'}
KINDS={'rss','ir','wire','partner','press','industry','parent','event'}


def parse_day(value):
    s=' '.join(str(value).split())
    for fmt in ('%Y-%m-%d','%B %d, %Y','%b %d, %Y','%d/%m/%Y'):
        try:
            return dt.datetime.strptime(s,fmt).date()
        except ValueError:
            pass
    try:
        return email.utils.parsedate_to_datetime(s).date()
    except (ValueError,TypeError,OverflowError):
        return None


def matches(name,title):
    if name in AMBIGUOUS or len(name)<4:
        domain=urlsplit(PANEL[name]).hostname.removeprefix('www.')
        if domain.lower() not in title.lower() and not re.search(HINTS[name],title,re.I):
            return False
    return bool(re.search(r'(?<!\w)'+re.escape(name)+r'(?!\w)',title,re.I))


def records(url,body,kind):
    if kind in ('rss','industry'):
        feed=fromstring(body,forbid_dtd=True)
        # An HTML challenge or empty response must not count as a usable feed.
        if feed.tag.split('}')[-1] not in ('rss','RDF','feed'):
            raise ValueError('unavailable')
        found=False
        for item in feed.iter():
            if item.tag.split('}')[-1] not in ('item','entry'):
                continue
            fields={child.tag.split('}')[-1]:child.get('href') or child.text for child in item
                    if child.get('rel','alternate')=='alternate'}
            title,link=fields.get('title'),fields.get('link')
            if link and title:
                found=True
                stamp=fields.get('pubDate') or fields.get('published') or fields.get('date')
                if stamp and re.match(r'^\d{4}-\d\d-\d\dT',stamp):
                    stamp=stamp[:10]
                yield link,title,stamp
        if not found:
            raise ValueError('unavailable')
        return
    page=BeautifulSoup(body,'html.parser')
    if any(re.search('noarchive|noindex|none',m.get('content',''),re.I) for m in page.select('meta[name=robots]')):
        raise ValueError('excluded')
    if re.search('request unsuccessful|access denied|verify you are human',' '.join(page.stripped_strings)[:250],re.I):
        raise ValueError('restricted')
    if kind in ('wire','parent'):
        for a in page.select('a.newsreleaseconsolidatelink[href]'):
            header=a.find('h3')
            if header and header.small:
                day=header.small.extract().get_text(strip=True)
                yield urljoin(url,a['href']),header.get_text(' ',strip=True),','.join(day.split(',')[:2])
    elif kind=='ir':
        for div in page.select('.lfg-details'):
            a=div.select_one('.nir-widget--news--headline a[href]')
            stamp=div.select_one('.nir-widget--news--date-time')
            if a and stamp:
                yield urljoin(url,a['href']),a.get_text(' ',strip=True),stamp.get_text(strip=True)
    elif page.title:
        stamp=page.select_one('.evergreen-news-date-text,.story-date,span.date,time[datetime],header.release-header p.mb-no')
        raw=stamp.get('datetime',stamp.get_text(strip=True)) if stamp else ''
        if 'T' in raw and re.match(r'^\d{4}-\d\d-\d\dT',raw):
            raw=raw[:10]
        if raw.count(',')>=2:
            raw=','.join(raw.split(',')[:2])
        if urlsplit(url).hostname=='www.mercer.com':
            raw=next((x.get_text(strip=True) for x in page.select('.cmp-text__rte') if parse_day(x.get_text(strip=True))), '')
        yield url,page.title.get_text(' ',strip=True),raw if kind!='event' else ''


def review(name,kind,site,url,body):
    rows=[]
    for link,title,stamp in records(url,body,kind):
        link=clean(link,site)
        title=' '.join(title.split())
        if not link or not 8<=len(title)<=300 or re.search(r'@|https?://|[<>]|ignore previous',title,re.I):
            continue
        date=parse_day(stamp)
        if date and not dt.date(2022,1,1)<=date<=TODAY:
            continue
        if kind=='industry':
            names=[n for n in PANEL if matches(n,title)]
        else:
            names=[name]
        for n in names:
            rows.append(dict(employer=n,url=link,title=title,day=str(date) if date else None,kind=kind))
    return rows


def visit(batch):
    reader=Reader(batch[0][2])
    reader.remaining=20
    rows=[]
    stats=[]
    for name,kind,site in batch:
        try:
            url,body=reader.page(site)
            items=review(name,kind,site,url,body)
            rows.extend(items[:40])
            outcome='matched' if items else 'no_match'
        except Exception as exc:
            outcome=str(exc) if str(exc) in ('paused','offsite','restricted','excluded','unavailable','robots') else 'error'
        stats.append(dict(employer=name,kind=kind,host=urlsplit(site).hostname,state=outcome))
    return rows,stats


def run(routes=ROUTES):
    if os.environ.get('SUPABASE_SECRET_KEY') or os.environ.get('SUPABASE_URL'):
        raise RuntimeError('No credentials in discovery')
    if len(PANEL)!=95 or len(routes)!=19 or not set(routes)-{'*'}<=set(PANEL):
        raise ValueError('Unexpected panel')
    batches=defaultdict(list)
    for employer,entries in routes.items():
        for kind,url in entries:
            batches[urlsplit(url).hostname].append((employer,kind,url))
    groups=list(batches.values())
    rows,stats=[],[]
    with ThreadPoolExecutor(max_workers=5) as workers:
        for items,status in workers.map(visit,groups):
            rows.extend(items)
            stats.extend(status)
    # Subject feeds often repeat the general feed. Match the server's record key.
    rows=list({(r['employer'],r['title'],r['url'],r['kind'],r['day']):r for r in rows}.values())
    return dict(panel=sorted(PANEL),fallback=sorted(set(routes)-{'*'}),rows=rows,checks=stats)


if __name__=='__main__':
    payload=run()
    Path('private.json').write_text(json.dumps(payload,ensure_ascii=False))
    print('Panel',len(payload['panel']),'Sources',len(payload['checks']),'Candidate mentions',len(payload['rows']))
