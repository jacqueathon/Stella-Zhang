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


def speakers(page, source, url, today):
    # Check each individual Event with the existing public collector's validity rules.
    for node in web.nodes(page.scripts):
        if node.get('@type') != 'Event':
            continue
        single = web.Page('')
        single.scripts = [node]
        if not next(web.event_records(single, url, source, today), None):
            continue
        for field in ('performer', 'speaker'):
            entries = node.get(field, [])
            for p in entries if isinstance(entries, list) else [entries]:
                if not isinstance(p, dict) or p.get('@type') != 'Person':
                    continue
                def label(key):
                    obj = p.get(key, '')
                    return obj.get('name') if isinstance(obj, dict) else obj
                yield row(p.get('name'), p.get('jobTitle'), label('worksFor'),
                          node.get('name'), url, today.isoformat(), 'speaker', label('alumniOf'))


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


def discover():
    today = dt.datetime.now(dt.timezone.utc).date()
    opener = request.build_opener(web.NoRedirect())
    rows, checked = {}, 0
    sources = json.loads((events/'sources.json').read_text())
    for url, name in [(EDWARDS, 'Edwards Lifesciences'), (INGRAM, 'Ingram Micro')]:
        sources.append(dict(name=name, listing=url, host=web.u.urlsplit(url).hostname))
    for source in sources:
        host, listing = source['host'], source['listing']
        errors, accepted = 0, 0
        try:
            robots = robotparser.RobotFileParser()
            robots.parse(web.fetch('https://'+host+'/robots.txt', host, opener).splitlines())
            if not robots.can_fetch(web.USER_AGENT, listing):
                raise ValueError('excluded')
            urls = [listing]
            if 'pattern' in source:
                urls = web.candidates(web.Page(web.fetch(listing, host, opener)), source)[:10]
            for url in urls:
                if not robots.can_fetch(web.USER_AGENT, url):
                    continue
                try:
                    time.sleep(1)
                    body = web.fetch(url, host, opener)
                    results = (speakers(web.Page(body), source, url, today)
                               if 'pattern' in source else leaders(body, source['name'], url, today))
                    for item in results:
                        if item:
                            rows[item['id']] = item
                            accepted += 1
                    checked += 1
                except Exception:
                    errors += 1
        except Exception:
            errors += 1
        print(host, 'accepted', accepted, 'errors', errors)
    if not checked or len(rows) > 150:
        raise RuntimeError('Check source coverage or unexpected volume')
    if not rows:
        print('::warning::No structured professionals found. Retaining existing directory.')
    Path('directory.json').write_text(json.dumps(list(rows.values())), encoding='utf8')


if __name__ == '__main__':
    discover()
