"""Additional public index pages. Matches are hints, never a claim of participation."""
import re
from urllib.parse import urlsplit
from collect import Reader, BeautifulSoup, PANEL, feed, futures, clean

SOURCES={
    'press':'https://www.prnewswire.com/rss/news-releases-list.rss',
    'wire':'https://www.globenewswire.com/RssFeed/subjectcode/01-Press%20Releases/feedTitle/GlobeNewswire%20-%20Press%20Releases',
    'campus':'https://news.uci.edu/feed/',
    'fairs':'https://career.uci.edu/career-fairs/',
    'award':'https://www.ces.tech/ces-innovation-awards/',
    'conference':'https://www.nvidia.com/gtc/sponsors/',
    'partner':'https://www.rubrik.com/blog',
}


def candidates(channel,site,body):
    if channel in ('press','wire','campus'):
        for url,(_,title) in feed(body,site).items():
            yield url,title
        return
    soup=BeautifulSoup(body,'html.parser')
    if any(re.search('noindex|noarchive|none',m.get('content',''),re.I) for m in soup.select('meta[name=robots]')):
        raise ValueError('excluded')
    for el in soup.select('h1,h2,h3,h4,li,a,img[alt]'):
        label=' '.join((el.get('alt') or el.get_text(' ',strip=True)).split())
        if 3<=len(label)<=165 and not re.search(r'@|https?://|[<>]',label):
            yield site,label


def match(title):
    for employer in PANEL:
        if len(employer)<5 or employer in ('Complex','Plug','Vast','Outpost','Point B','Reformation'):
            continue
        if re.search(r'(?<!\w)'+re.escape(employer)+r'(?!\w)',title,re.I):
            yield employer


def survey(channel):
    try:
        site=SOURCES[channel]
        url,b=Reader(site).page(site)
        found=set()
        for u,t in candidates(channel,url,b):
            if not clean(u,site):
                continue
            for employer in match(t):
                found.add((employer,u,t))
        return channel,sorted(found)[:100]
    except Exception:
        return channel,None


def enrich(rows,feeds_only=False):
    index={r['employer']:r for r in rows}
    states={}
    channels=list(SOURCES)[:3] if feeds_only else list(SOURCES)
    with futures.ThreadPoolExecutor(max_workers=3) as pool:
        for channel,hits in pool.map(survey,channels):
            states[channel]='failed' if hits is None else 'read'
            for name,u,t in hits or []:
                extra=index[name].setdefault('extra',[])
                if len(extra)<8:
                    extra.append(dict(kind=channel,url=u,title=t))
    return states

