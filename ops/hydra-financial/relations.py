"""Read a small allowlisted IR sample. Never use page links as financial facts."""
import calendar
import contextlib
import html.parser
import http.client
import re
import signal
import subprocess
import sys
import tempfile
import threading
import time
from datetime import date, datetime
from decimal import Decimal
from urllib.error import HTTPError
from urllib.parse import unquote, urldefrag, urljoin, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

MAX_BYTES = 8_000_000
_MONTH = (r'(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|'
          r'Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)')
_DATE = fr'(?:{_MONTH}\.? +\d{{1,2}},? +20\d{{2}}|20\d{{2}}-\d{{2}}-\d{{2}}|\d{{1,2}}/\d{{1,2}}/20\d{{2}})'
_QUARTER = r'(?:(?:first|second|third|fourth|fiscal) +)?quarter'
_PERIOD = (fr'\b(?:three months|{_QUARTER}(?: (?:of )?(?:fiscal )?20\d{{2}})?'
           fr'(?: and (?:full |fiscal )?year)?) ended (?:on )?({_DATE})\b')
_LABEL = r'(?:Q[1-4]|[1-4]Q|(?:first|second|third|fourth) quarter)'
_METRICS = {'revenue': r'(?:total )?(?:net )?revenues?', 'net_income': 'net (?:income|loss)',
            'operating_income': r'(?:operating (?:income|loss)|(?:income|loss) from operations)',
            'rd': r'research and development(?: expenses?)?'}
_MONEY = r'\$\s*([+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?) *(billion|million|thousand|bn|m|b|k)\b'
_SCALE = dict(billion=10**9, million=10**6, thousand=1000, bn=10**9, b=10**9, m=10**6, k=1000)
_LEAD = re.compile(r'\b(?:we (?:expect|plan|intend|anticipate|believe|will)|guidance|outlook|'
                   r'headcount|hiring|expan(?:sion|ding)|restructuring|strategic priorities)\b', re.I)
_SKIP = {'style','script','noscript','svg','template'}


def _clean(value):
    return ' '.join(value.split())


class _Page(html.parser.HTMLParser):
    def __init__(self):
        super().__init__()
        self.lines, self.links, self.dates = [], [], []
        self.skip = self.in_title = False
        self.anchor, self.label, self.title = '', [], []

    def handle_starttag(self, tag, attrs):
        if self.skip:
            return
        if tag in _SKIP:
            self.skip = tag
            return
        a = dict(attrs)
        if tag in ('div','p','li','br','h1','h2','h3','tr','td','section'):
            self.lines.append('\n')
        if tag == 'meta' and (a.get('property') or a.get('name')) in ('article:published_time','datePublished','pubdate'):
            self.dates.append(a.get('content') or '')
        if tag == 'time' and a.get('datetime'):
            self.dates.append(a['datetime'])
        if tag == 'title':
            self.in_title = True
        if tag == 'a':
            self.anchor = a.get('href') or ''
            self.label = [a.get('title') or '', a.get('aria-label') or '']

    def handle_endtag(self, tag):
        if self.skip:
            if self.skip == tag:
                self.skip = False
            return
        if tag == 'title':
            self.in_title = False
        if tag == 'a' and self.anchor:
            self.links.append((self.anchor, _clean(' '.join(self.label))[:240]))
            self.anchor = ''
        if tag in ('div','p','li','h1','h2','h3','tr','section'):
            self.lines.append('\n')

    def handle_data(self, data):
        if self.skip:
            return
        if self.in_title:
            self.title.append(data)
        else:
            self.lines.append(data)
        if self.anchor:
            self.label.append(data)


def _safe(url, hosts):
    try:
        u = urlsplit(url)
        host = u.hostname or ''
        return (len(url) <= 1500 and u.scheme == 'https' and u.netloc.lower() == host
                and not re.search(r'[\x00-\x20\\\x7f]',url)
                and re.fullmatch(r'(?:[a-z0-9-]+\.)+[a-z]{2,63}',host)
                and any(host == h or (h.startswith('*.') and host.endswith(h[1:])) for h in hosts))
    except ValueError:
        return False


class _NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def _fetch(url, seconds):
    request = Request(url, headers={'User-Agent':'HydraStack/2.2 public investor research',
                                   'Accept-Encoding':'identity'})
    with build_opener(_NoRedirect()).open(request,timeout=min(8,seconds)) as res:
        if int(res.getheader('Content-Length') or 0) > MAX_BYTES or res.status != 200:
            raise ValueError('Rejected size or response status')
        raw = res.read(MAX_BYTES+1)
        if len(raw) > MAX_BYTES:
            raise ValueError('Response exceeds limit')
        return raw


def _pdf(raw):
    # Linux runner. Isolate parsing and cap memory, CPU, output and wall time.
    script = """
import os,resource
for limit,size in ((resource.RLIMIT_AS,384*1024**2),(resource.RLIMIT_CPU,4),(resource.RLIMIT_FSIZE,2_000_001)):
    resource.setrlimit(limit,(size,size))
os.execvp('pdftotext',['pdftotext','-f','1','-l','12','-layout','-','-'])
"""
    with tempfile.TemporaryFile() as stream, subprocess.Popen([sys.executable,'-I','-c',script],env={'PATH':'/usr/bin:/bin'},
                          stdin=subprocess.PIPE,stdout=stream,stderr=subprocess.DEVNULL) as p:
        try:
            p.communicate(raw, timeout=6)
            stream.seek(0)
            out=stream.read(2_000_001)
            if p.returncode or len(out)>2_000_000:
                raise ValueError('Unreadable PDF')
            return out.decode('utf-8','replace')
        finally:
            if p.poll() is None:
                p.kill()


def _read(raw):
    page = _Page()
    if raw.startswith(b'%PDF-'):
        content = _pdf(raw)
    else:
        if b'<' not in raw[:1000] or b'\x00' in raw[:1000]:
            raise ValueError('Unsupported format')
        page.feed(raw.decode('utf-8','replace'))
        page.close()
        content = ''.join(page.lines)
    lines = [_clean(s)[:1800] for s in content[:500_000].splitlines() if s.strip()]
    if not lines:
        raise ValueError('Empty document')
    return page, lines


def _day(text):
    text = text.replace(',','').replace('.','')
    for fmt in ('%Y-%m-%d','%m/%d/%Y','%B %d %Y','%b %d %Y'):
        try:
            return datetime.strptime(text,fmt).date()
        except ValueError:
            pass
    return None


def _published(page, lines, today):
    for s in page.dates + lines[:40]:
        m = re.match(fr'^({_DATE})(?:T\d|\s|$)',s,re.I)
        if not m:
            m = re.search(fr'\b({_DATE}) +(?:/PRNewswire|\(GLOBE NEWSWIRE|--|/Business Wire)',s,re.I)
        if m and (d := _day(m[1])):
            return d if d <= today else None
    return None


def _metrics(url, lines, published):
    """Only explicit quarter statements with scale, period and publication date.

    Omit bare columns, annual totals, adjustments, guidance and non-calendar
    periods. Ambiguous repeats remain unpopulated for manual review.
    """
    if not published:
        return []
    sample = ' '.join(lines)[:40000]
    ends = {_day(d) for d in re.findall(_PERIOD,sample,re.I)}
    if len(ends)!=1 or re.search(r'\b(?:13|14|52|53)[ -]weeks?\b|\b(?:CAD|AUD|HKD|NZD)\b|C\$',sample,re.I):
        return []
    end = ends.pop()
    if not end or not (0 <= (published-end).days <= 120) or end.day != calendar.monthrange(end.year,end.month)[1]:
        return []
    start = date(end.year-int(end.month<3),(end.month-3)%12+1,1)
    labelled = {w for w in ('first','second','third','fourth')
                if re.search(fr'\b{w} quarter(?: (?:of )?(?:fiscal )?20\d{{2}})?(?: and (?:full |fiscal )?year)? ended',sample,re.I)}
    found = {}
    for line in lines:
        if re.match(r'^(?:financial )?(?:guidance|outlook|forward.looking|reconciliation)',line,re.I):
            break
        if re.search(r'non.gaap|adjusted|guidance|expect|outlook|projected|forecast|pro forma|segment',line,re.I):
            continue
        for metric, term in _METRICS.items():
            m = re.match(fr'^(?:GAAP )?(?:(?P<label>{_LABEL}) (?:GAAP )?)?(?P<metric>{term})'
                         fr'(?: (?:for (?:the )?{_PERIOD}))?(?:[: ,]+)(?:was |were |of |totalled |totaled )?{_MONEY}',line,re.I)
            if not m or not (m['label'] or m[3]):
                continue
            if m['label']:
                word = m['label'].lower().split()[0]
                number = re.search(r'[1-4]',word)
                if number:
                    word = ('first','second','third','fourth')[int(number[0])-1]
                if labelled != {word}:
                    continue
            value = Decimal(m[4].replace(',','')) * _SCALE[m[5].lower()]
            if m[3] and _day(m[3]) != end:
                continue
            if 'loss' in m['metric'].lower():
                value = -abs(value)
            if int(value) == value and abs(value)<10**16:
                found.setdefault(metric,set()).add(int(value))
    metrics = {k: {'value':next(iter(vals)),'unit':'USD','method':'reported',
                   'sources':[{'url':url,'tag':'IR release '+k,'filed':published.isoformat()}]}
               for k,vals in found.items() if len(vals)==1}
    return [{'start':str(start),'end':str(end),'metrics':metrics}] if metrics else []


def _links(page, url, hosts):
    hits = []
    for href,label in page.links[:1200]:
        try:
            target = urldefrag(urljoin(url,href))[0]
        except ValueError:
            continue
        if not _safe(target,hosts) or target == url:
            continue
        hint = _clean(re.sub(r'[-_/]+',' ',label+' '+unquote(urlsplit(target).path)))
        if (re.search(r'webcast|audio|\.mp[34]|\.zip|presentation slides|transcript',hint,re.I)
                or not re.search(fr'{_LABEL}|10 Q|shareholder|earnings|quarterly results|financial results|press release|results release', hint,re.I)):
            continue
        year = max(re.findall(r'20[1-3]\d',hint),default='')
        hits.append((year,target,label))
    return [(u,t) for _,u,t in sorted(hits,key=lambda h:h[0],reverse=True)]


@contextlib.contextmanager
def _deadline():
    def stop(*_):
        raise TimeoutError('IR time limit')
    active = (threading.current_thread() == threading.main_thread()
              and hasattr(signal,'setitimer') and signal.getitimer(signal.ITIMER_REAL)[0]==0)
    if active:
        old = signal.signal(signal.SIGALRM,stop)
        signal.setitimer(signal.ITIMER_REAL,39)
    try:
        yield
    finally:
        if active:
            signal.setitimer(signal.ITIMER_REAL,0)
            signal.signal(signal.SIGALRM,old)


def collect(config, as_of, known=()):
    """Single-threaded Linux job. Visit one index and up to six linked sources."""
    today = date.fromisoformat(as_of)
    hosts = set(config['hosts'])
    root = config['url']
    result = {'status':'unavailable','documents':[],'quarters':[]}
    stop = time.monotonic()+39
    if not _safe(root,hosts):
        return result
    seen = set(known)
    seen.discard(root)
    queue = [(root,'')] + [(s,'') for s in config.get('seeds',[])]
    attempts = failed = 0
    with _deadline():
        while queue and attempts<7 and len(result['documents'])<6:
            url,label = queue.pop(0)
            if url in seen or not _safe(url,hosts):
                continue
            seen.add(url)
            try:
                if attempts:
                    time.sleep(0.5)
                remaining = stop-time.monotonic()
                if remaining<=1:
                    failed+=1
                    break
                attempts+=1
                page,lines = _read(_fetch(url,remaining))
                queue.extend(_links(page,url,hosts))
                pub = _published(page,lines,today)
                title = (_clean(' '.join(page.title)) or label or lines[0])[:180]
                if url==root and not re.search(_PERIOD,' '.join(lines)[:40000],re.I):
                    continue
                leads = []
                for s in lines:
                    if pub and _LEAD.search(s) and len(s.split())>=7:
                        leads.append(' '.join(s.split()[:22]) + ('…' if len(s.split())>22 else ''))
                        break
                result['documents'].append(dict(url=url,title=title,date=str(pub) if pub else None,commentary=leads))
                if config.get('currency','USD')=='USD' and config.get('calendar_months',True):
                    result['quarters'].extend(_metrics(url,lines,pub))
            except HTTPError as exc:
                exc.close()
                failed+=1
                if exc.code in (403,429):
                    result['status']='blocked'
                    return result
            except (OSError,ValueError,http.client.HTTPException,subprocess.SubprocessError,AssertionError):
                failed+=1
                if time.monotonic()>=stop:
                    break
    if result['documents']:
        result['status']='partial' if failed else 'ok'
    elif not failed:
        result['status']='no_new_documents'
    return result
