"""Extract dated public speaker facts. Only the original event and speaker's own link supply evidence."""
import datetime as dt
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import sys

# Reuse the directory publisher's strict personal-profile format when run as a script.
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'directory'))
try:
    from profile_links import canonical, person_links
finally:
    sys.path.pop(0)


def window_start(today):
    try:
        return today.replace(year=today.year - 5)
    except ValueError:  # 29 February
        return today.replace(year=today.year - 5, day=28)


def _date(value):
    if not isinstance(value, str):
        return None
    try:
        if re.fullmatch(r'\d{4}-\d{2}-\d{2}', value):
            return dt.date.fromisoformat(value)
        if re.match(r'^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}', value):
            # Keep the programme's local date, even when UTC falls on the following day.
            return dt.datetime.fromisoformat(value.replace('Z', '+00:00')).date()
        return dt.datetime.strptime(value, '%B %d, %Y').date()
    except ValueError:
        return None


def _text(value):
    return ' '.join(value.split()) if isinstance(value, str) else ''


def _items(value):
    return value if isinstance(value, list) else [value]


def _nodes(value):
    for item in _items(value):
        if isinstance(item, dict):
            yield item
            for key in ('@graph', 'itemListElement', 'item', 'event', 'mainEntity'):
                if key in item:
                    yield from _nodes(item[key])


def _types(node):
    return {t.rsplit('/', 1)[-1] for t in _items(node.get('@type')) if isinstance(t, str)}


def _resolve(value, index):
    if not isinstance(value, dict):
        return None
    ref = value.get('@id')
    if ref is None:
        return value
    if not isinstance(ref, str):
        return None
    original = index.get(ref, {})
    if original is None or any(k in original and original[k] != v for k, v in value.items()):
        return None  # Duplicate or contradictory identity.
    return {**original, **value}


def _structured(event, index):
    for key in ('speaker', 'performer', 'panelist'):
        for entry in _items(event.get(key)):
            person = _resolve(entry, index)
            if not person or 'Person' not in _types(person) or 'Organization' in _types(person):
                continue
            company = person.get('worksFor')
            if isinstance(company, dict):
                org = _resolve(company, index)
                if not org or 'Person' in _types(org):
                    continue
                company = org.get('name')
            yield person.get('name'), person.get('jobTitle'), company, list(person_links(person))


_BLOCKS = {'title', 'div', 'p', 'article', 'section', 'li', 'br', 'time', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'tr', 'td'}
_SKIP = {'nav', 'footer', 'aside', 'template', 'noscript', 'style', 'script', 'svg'}
_STOP = re.compile(r'\b(cancelled|canceled|postponed|rescheduled)\b', re.I)
_DEGREE = re.compile(r"(?:FTMBA|FEMBA|EMBA|Flex MBA|MBA|MFin|MSBA|MPAc|MSBTM|MiM|MIE)\s*[’‘']?(?:20)?\d\d", re.I)
_SECTION = re.compile(r'(?:meet (?:our |the )?|featured |guest )?(?:speakers?|panell?ists?|alumni panel|event schedule)\s*:?', re.I)
_CONTACT = re.compile(r'@|https?:|www\.|[<>]|\d[\d ().+-]{7,}\d', re.I)


class _Programme(HTMLParser):
    """Keep only visible block text and each anchor's own label. Never follow links."""
    def __init__(self):
        super().__init__()
        self.lines, self.scripts, self.dates = [], [], set()
        self.parts, self.links, self.anchor = [], [], None
        self.skip, self.script, self.heading = [], None, ''

    def flush(self):
        text = _text(' '.join(self.parts))
        if text:
            self.lines.append((text, self.heading, self.links))
        self.parts, self.links, self.anchor = [], [], None

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if not self.skip and tag == 'script' and (a.get('type') or '').lower() == 'application/ld+json':
            self.script = []
        hidden = 'hidden' in a or _text(a.get('aria-hidden')).lower() == 'true'
        if (tag in _SKIP or (self.skip and tag == self.skip[-1]) or
                (hidden and tag != 'br' and (tag in _BLOCKS or tag in {'a', 'span'}))):
            self.skip.append(tag)
        if self.skip:
            return
        if tag in _BLOCKS:
            self.flush()
        if tag in {'title', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'}:
            self.heading = tag
        if tag == 'time' and a.get('datetime'):
            self.dates.add(_date(a['datetime']))
        if tag == 'a' and len(a) == len(attrs):
            self.anchor = (canonical(a.get('href')), [], [_text(a.get(k)) for k in ('aria-label', 'title')])

    def handle_data(self, data):
        if self.script is not None:
            self.script.append(data)
        elif not self.skip:
            self.parts.append(data)
            if self.anchor:
                self.anchor[1].append(data)

    def handle_endtag(self, tag):
        if tag == 'script' and self.script is not None:
            try:
                self.scripts.append(json.loads(''.join(self.script)))
            except (ValueError, RecursionError):
                pass
            self.script = None
        if self.skip:
            if tag == self.skip[-1]:
                self.skip.pop()
            return
        if tag == 'a' and self.anchor:
            url, parts, label = self.anchor
            if url:
                self.links.append((url, _text(' '.join(parts)), label))
            self.anchor = None
        if tag in _BLOCKS:
            self.flush()
            self.heading = ''


_OPEN_TAB = re.compile(r'\s*\(opens in (?:a )?new tab\)$', re.I)
_NAME_DEGREE = re.compile(r"^(.+?)(?:,\s*|\s+)" + _DEGREE.pattern + '$', re.I)
_ROLE = re.compile(r'\b(analyst|associate|specialist|coordinator|manager|director|president|consultant|'
                   r'lead|leader|engineer|developer|banker|accountant|partner|officer|advisor|scientist|'
                   r'executive|designer|intern|founder|head|strategist|talent acquisition|VP|CEO|CFO|COO|CMO|CTO)\b', re.I)
_END = re.compile(r'^(?:attendees?|participants?|registration|add to (?:my )?calendar|sponsors?|moderators?|'
                  r'contact|register|guests?|agenda|lunch|break|location|Q&A|closing)\b', re.I)
_MERAGE = re.compile(r'https://merage\.uci\.edu/events/(20\d\d)/(\d\d)/[A-Za-z0-9_.-]+\.html$')


def _programme_rows(lines):
    # Accept only a labelled speaker in an explicit programme section. A degree
    # marker or a direct name anchor distinguishes names from narrative text.
    active = False
    for i, (text, heading, links) in enumerate(lines):
        if _SECTION.fullmatch(text) or re.search(r'\bour alumni will share\b', text, re.I):
            active = True
            continue
        if _END.match(text) or (heading in {'h1', 'h2'} and not links and not _ROLE.search(text)):
            active = False
        if not active or i + 1 >= len(lines):
            continue
        text = _OPEN_TAB.sub('', text)
        degree = _NAME_DEGREE.fullmatch(text)
        name = degree[1].strip() if degree else text
        j = i + 1
        separate = _DEGREE.fullmatch(lines[j][0])
        if separate:
            j += 1
        valid = {'', 'linkedin', 'linkedin profile', name.casefold(), text.casefold(), name.casefold() + ' on linkedin'}
        profiles = [url for url, anchor, labels in links if _OPEN_TAB.sub('', anchor) in (name, text)
                    and all(_OPEN_TAB.sub('', label).casefold() in valid for label in labels)]
        if (not degree and not separate and not profiles) or j >= len(lines):
            continue
        title = lines[j][0]
        if (not _ROLE.search(title) or lines[j][2] or _END.match(title)
                or re.search(r'\b(served from|formerly|retired)\b', title, re.I)):
            continue
        # A separate organisation line can follow a title containing punctuation.
        # Consume it only when the next block cannot be another speaker or heading.
        after = lines[j + 1] if j + 1 < len(lines) else None
        separate_employer = (
            after and not after[2] and not _END.match(after[0]) and not _SECTION.fullmatch(after[0])
            and not _NAME_DEGREE.fullmatch(after[0]) and not _ROLE.search(after[0])
            and not (j + 2 < len(lines) and _DEGREE.fullmatch(lines[j + 2][0]))
            and len(after[0].split()) <= 10 and not re.search(r'[!?]|\. ', after[0])
        )
        if separate_employer and ' @ ' not in title and ' at ' not in title and (
                ' - ' not in title or ',' in title):
            yield name, title, after[0], profiles
        else:
            pair = re.fullmatch(r'(.+?)(?:, | at | @ | - )(.+)', title)
            if pair and _ROLE.search(pair[1]):
                yield name, pair[1], pair[2], profiles
            elif pair and _ROLE.search(pair[2]) and title.startswith(pair[1] + ', '):
                # Some alumni panels put the organisation before the role.
                yield name, pair[2], pair[1], profiles


def _merage_metadata(page, url, path, structured_date=None):
    dates = set(page.dates)
    if structured_date:
        dates.add(structured_date)
    titles = {}
    for text, tag, _ in page.lines:
        if re.fullmatch(r'\w+ \d{1,2}, \d{4}|\d{4}-\d{2}-\d{2}', text):
            dates.add(_date(text))
        if tag in ('h1', 'title', 'h2') and not _SECTION.fullmatch(text):
            titles.setdefault(tag, text.split(' | Paul Merage School')[0])
    stamp = re.search(r'(?<!\d)(\d\d)(\d\d)(\d\d)\.html$', url)
    if stamp:
        year, month = path.groups()
        if stamp[1] != month or stamp[3] != year[-2:]:
            return None, None
        dates.add(_date(f'{year}-{month}-{stamp[2]}'))
    date = next(iter(dates)) if len(dates) == 1 else None
    return (date if date and date.strftime('%Y/%m') == '/'.join(path.groups()) else None,
            titles.get('h1') or titles.get('title') or titles.get('h2'))


def extract_events(body: str, url: str, today: dt.date) -> list[dict]:
    """Return facts as of the event date. The caller controls the approved source list."""
    page = _Programme()
    try:
        page.feed(body)
        page.close()
        page.flush()
        nodes = list(_nodes(page.scripts))
    except (ValueError, AssertionError, RecursionError):
        return []
    start = window_start(today)
    records, owners = {}, {}

    def accept(date, topic, candidates):
        if not date or not start <= date < today:
            return
        for name, title, company, links in candidates:
            name, title, company, topic = map(_text, (name, title, company, topic))
            fields = name, title, company, topic
            if (not all(2 <= len(x) <= n for x, n in zip(fields, (100, 150, 140, 180)))
                    or _CONTACT.search(' '.join(fields)) or not 2 <= len(name.split()) <= 8
                    or not re.fullmatch(r"[^\W\d_](?:[^\W\d_]|[.'’ -])+", name)
                    or re.search(r'\b(attendee|participant|former|retired)\b', title, re.I)):
                continue
            identity = (name.casefold(), company.casefold())
            key = (*fields, date.isoformat())
            claims = records.setdefault(key, {})
            for link in links:
                claims[link.casefold()] = link
                owners.setdefault(link.casefold(), set()).add(identity)

    index = {}
    for node in nodes:
        ref = node.get('@id')
        if isinstance(ref, str):
            index[ref] = None if ref in index else node
    events = [n for n in nodes if any(t.endswith('Event') for t in _types(n))]
    path = _MERAGE.fullmatch(url)
    if any(_STOP.search(line) for line, _, _ in page.lines):
        return []
    for event in events:
        if (re.search('cancelled|canceled|postponed|rescheduled', str(event.get('eventStatus')), re.I)
                or _STOP.search(_text(event.get('name')))):
            continue
        date, topic = _date(event.get('startDate')), event.get('name')
        if path and len(events) == 1 and date:
            date, _ = _merage_metadata(page, url, path, date)
        accept(date, topic, _structured(event, index))
        if path and len(events) == 1:
            accept(date, topic, _programme_rows(page.lines))
    if path and not events:
        accept(*_merage_metadata(page, url, path), _programme_rows(page.lines))

    rows = []
    for (name, title, company, topic, date), claims in records.items():
        link = next(iter(claims.values())) if len(claims) == 1 else None
        rows.append(dict(name=name, title=title, company=company, topic=topic, source_url=url,
                         event_date=date, linkedin_url=link if link and len(owners[link.casefold()]) == 1 else None))
    return rows
