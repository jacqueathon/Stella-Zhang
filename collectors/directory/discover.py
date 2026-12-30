"""Only explicitly listed professional roles. Never crawl social profiles or attendees."""
import datetime as dt
import hashlib
import json
import re
import sys
import time
from html.parser import HTMLParser
from pathlib import Path
from urllib import request, robotparser
from leadership import pairs
from profile_links import ProfileClaims, person_links

events = Path(__file__).resolve().parents[1] / 'daily-events'
sys.path.insert(0, str(events))
import collect as web

EDWARDS = 'https://www.edwards.com/about-us/our-leaders'
INGRAM = 'https://www.ingrammicro.com/en-us/company/about-us/leadership-team'


def row(name, title, company, topic, url, checked, kind, school=''):
    fields = [web.clean(x, n) for x, n in zip(
        (name, title, company, topic, school), (100, 150, 140, 180, 140))]
    name, title, company, topic, school = fields
    if len(name.split()) < 2 or not all(len(x) >= 2 for x in fields[:4]):
        return None
    if re.search(r'@|https?:|\d[\d ().+-]{7,}\d|^(?:former|retired)\b', ' '.join(fields), re.I):
        return None
    if re.search(r'\b(former|retired)\b', title, re.I):
        return None
    identity = (name+'|'+company).casefold()
    return dict(id='net-'+hashlib.sha256(identity.encode()).hexdigest()[:24],
                name=name, title=title, company=company, topic=topic,
                school=school, source_url=url, checked_on=checked, kind=kind)


def speakers(page, source, url, today, claims=None):
    # Check each individual Event with the existing public collector's validity rules.
    nodes=list(web.nodes(page.scripts))
    by_id, duplicate_ids = {}, set()
    for node in nodes:
        key = node.get('@id')
        if isinstance(key, str):
            if key in by_id:
                duplicate_ids.add(key)
            by_id[key] = node
    for node in nodes:
        if not any(t == 'Event' or (isinstance(t,str) and t.endswith('Event')) for t in ([node.get('@type')] if isinstance(node.get('@type'),str) else node.get('@type',[]))):
            continue
        single = web.Page('')
        single.scripts = [node]
        if not next(web.event_records(single, url, source, today), None):
            continue
        for field in ('performer', 'speaker'):
            entries = node.get(field, [])
            for p in entries if isinstance(entries, list) else [entries]:
                referenced = {}
                if isinstance(p,dict) and isinstance(p.get('@id'),str):
                    referenced = by_id.get(p['@id'], {})
                    p={**referenced,**p}
                if not isinstance(p,dict) or 'Person' not in ([p.get('@type')] if isinstance(p.get('@type'),str) else p.get('@type',[])):
                    continue
                def label(key):
                    obj = p.get(key, '')
                    if isinstance(obj,dict) and isinstance(obj.get('@id'),str): obj={**by_id.get(obj['@id'],{}),**obj}
                    return obj.get('name') if isinstance(obj, dict) else obj
                item = row(p.get('name'), p.get('jobTitle'), label('worksFor'),
                           node.get('name'), url, today.isoformat(), 'speaker', label('alumniOf'))
                if item and claims is not None and referenced.get('@id') not in duplicate_ids and all(
                        p.get(k) == referenced[k] for k in ('name', 'jobTitle', 'worksFor') if k in referenced):
                    claims.add(item, person_links(p))
                    claims.add(item, person_links(referenced))
                yield item


class Leaders(HTMLParser):
    # Require a name heading immediately followed by a short executive title.
    def __init__(self):
        super().__init__()
        self.blocks, self.tag, self.parts = [], None, []

    def handle_starttag(self, tag, attrs):
        if tag in ('h2', 'h3', 'h4', 'p'):
            self.tag, self.parts = tag, []

    def handle_data(self, data):
        if self.tag:
            self.parts.append(data)

    def handle_endtag(self, tag):
        if tag == self.tag:
            self.blocks.append((tag, web.clean(' '.join(self.parts))))
            self.tag = None


def leaders(body, company, url, today):
    parser = Leaders()
    parser.feed(body)
    for (tag, name), (next_tag, title) in zip(parser.blocks, parser.blocks[1:]):
        if tag not in ('h3', 'h4') or next_tag != 'p' or len(name.split()) > 6:
            continue
        if not re.fullmatch(r"[\w.'’ ,\-]+", name) or 'leadership' in name.lower():
            continue
        if len(title) > 110 or title.endswith(',') or not re.match(
                r'^(?:Corporate |Senior |Executive |Global )?(?:Chief |President\b|Vice President\b|CEO\b|CFO\b)', title):
            continue
        if '. ' in title or re.search(r'\b(is|was|joined|serves)\b', title):
            continue
        yield row(name, title, company, 'Executive leadership', url,
                  today.isoformat(), 'leadership')


def discover(today=None, fetcher=None, delay=0.5):
    today=today or dt.datetime.now(dt.timezone.utc).date()
    opener=request.build_opener(web.NoRedirect())
    fetcher=fetcher or (lambda url,host:web.fetch(url,host,opener))
    sources=json.loads((Path(__file__).parent/'sources.json').read_text())
    events_sources=json.loads((events/'sources.json').read_text())
    rows,checked,robots_cache,success_companies={},0,{},set()
    claims = ProfileClaims()
    def fetch_allowed(url,host):
        if host not in robots_cache:
            try:
                rp=robotparser.RobotFileParser()
                rp.parse(fetcher('https://'+host+'/robots.txt',host).splitlines())
                robots_cache[host]=rp
            except Exception:
                robots_cache[host]=None
        rp=robots_cache[host]
        if rp is None or not rp.can_fetch(web.USER_AGENT,url):
            raise ValueError('robots unavailable or excluded')
        time.sleep(delay)
        return fetcher(url,host)
    def accept(items, body, *, leadership=False):
        seen={}
        for item in items:
            if item and item['id'] not in seen:
                seen[item['id']] = item
                rows.setdefault(item['id'],item)
                if len(seen)>=35:break
        if seen and leadership and 'ld+json' in body.lower():
            claims.leadership(seen.values(), web.nodes(web.Page(body).scripts))
        claims.cards(seen.values(), body)
        return len(seen)
    for source in sources:
        company,url=source['company'],source['url']
        if source.get('fallback') and company in success_companies:continue
        host=web.u.urlsplit(url).hostname
        accepted=0
        try:
            body=fetch_allowed(url,host);checked+=1
            if source['mode']=='legacy':items=leaders(body,company,url,today)
            else:
                items=(row(n,t,company,source.get('topic','Executive leadership'),url,today.isoformat(),'leadership') for n,t in pairs(body,source))
            accepted=accept(items, body, leadership=True)
            if accepted:success_companies.add(company)
            print(f"{host}: accepted {accepted} errors 0")
        except Exception as exc:
            print(f"{host}: accepted 0 errors 1 ({type(exc).__name__} {getattr(exc,'code','')})")
    for source in events_sources:
        host,listing=source['host'],source['listing']
        errors=accepted=0
        try:
            page=web.Page(fetch_allowed(listing,host))
            # Preserve published listing order and prioritise configured upcoming event seeds.
            ordered=[]
            for href in source.get('seeds',[])+page.links:
                try:
                    url=web.safe_url(web.u.urljoin(listing,href),host)
                    if re.fullmatch(source['pattern'],web.u.urlsplit(url).path) and url not in ordered:ordered.append(url)
                except (ValueError,TypeError):pass
            for url in ordered[:12]:
                try:
                    body=fetch_allowed(url,host);checked+=1
                    accepted+=accept(speakers(web.Page(body),source,url,today,claims), body)
                except Exception:errors+=1
        except Exception:errors+=1
        print(host,'event speakers accepted',accepted,'errors',errors)
    if not checked or len(rows)>400:
        raise RuntimeError('Check source coverage or unexpected volume')
    if not rows:print('::warning::No structured professionals found. Retaining existing directory.')
    claims.apply(rows.values())
    linked = sum('linkedin_url' in item for item in rows.values())
    print('Public LinkedIn profiles:', linked, 'of', len(rows))
    if rows and not linked:
        print('::warning::No direct LinkedIn profiles confirmed on the retained directory pages.')
    return list(rows.values())

if __name__ == '__main__':
    Path('directory.json').write_text(json.dumps(discover(),ensure_ascii=False), encoding='utf8')
