"""Private editorial triage. Only pre-mapped facts can enter a draft.

An event label describes the wording of a source, never the employer. Alternate
links denote potential syndication, not independent corroboration.
"""
import re
from datetime import date, datetime, timezone
from urllib.parse import parse_qsl, urlencode, urlsplit

_ORDER = ('fact', 'article', 'filing', 'press_release', 'news')
_TOPICS = {
    'workforce': r'layoffs?|laid off|laying off|staff cuts?|job losses|redundan\w*|job cuts?|hiring|headcount|workforce|employees?|staffing',
    'legal': r'lawsuit|litigation|court|indict\w*|regulatory|investigation|settlement',
    'investment': r'fundraising|financing|capital|investment|funding|raises?d?|series [a-h]',
    'financial': r'financial|results|profit\w*|earnings|revenue|margin|quarterly|net loss',
    'commercial': r'commercial|sales|contracts?|orders?|customers?|clients?',
    'expansion': r'expan\w+|footprint|new (?:offices?|facilit(?:y|ies)|markets?)',
    'leadership': r'leadership|appoint\w*|ceo|cto|cfo|executive|resigns?|chairman',
    'partnership': r'partner\w*|alliance|collaborat\w+',
    'strategy': r'strategy|merger|failed to agree terms|acquisition|acquir\w+|divest\w*|restructur\w+',
    'technology': r'technology|products?|software|research|innovation|patent|prototype',
    'reputation': r'reputation|controversy|awards?|recognition|misconduct',
    'operations': r'operations?|factory|production|closures?|supply chain|launch\w*|recalls?',
}
_POS = (r'wins?|won|awarded|secured|record (?:revenue|profit|sales)|'
        r'(?:signed|announced|expanded) (?:an? )?(?:\w+ ){0,4}partnership|'
        r'(?:expansion of|expanded) (?:its )?(?:\w+ ){0,3}(?:facilities|operations|offices|fleet)|'
        r'new (?:facility|contract|partnership)|successfully launched|raised (?:funding|capital)|'
        r'(?:revenue|profit|sales|orders|visitors|user count)\b.{0,36}?\b(?:grew|increased|rose|up \d+|growth)|'
        r'(?:increase|rise) in (?:\w+ ){0,4}(?:revenue|profit|sales)|resumed after an outage')
_NEG = (r'layoffs?|laid off|laying off|job cuts?|cutting jobs|hiring freeze|'
        r'(?:reduc\w*|cut\w*|eliminat\w*|terminat\w*) (?:\w+ ){0,3}(?:headcount|workforce|roles|jobs|employees|positions)|'
        r'terminat(?:ed|ing|ion of) (?:\w+ ){0,2}(?:contract|deal|agreement)|'
        r'failed to agree (?:on )?terms|redundancies|closures?|recall(?:ed|s)?|bankrupt\w*|lawsuit|fined|'
        r'delays?|delayed|cancelled|canceled|lost|shutdown|outage|'
        r'(?:revenue|profit|sales) (?:declined|decreased|fell|down|decline)')
_DISPUTE = r'den(?:y|ies|ied)|dispute[sd]?|contradicts?|incorrect|refutes?|retract\w*|no plans|did not|will not'
_GENERIC = {'plug', 'vast', 'complex', 'outpost', 'rpa', 'axs', 'cx2', 'hadrian', 'figs',
            'discord', 'twitch', 'lightspark', 'reddit', 'point b'}
_STOP = set('a the for of to on by its and in at with announces announced reports reported'.split())


def _words(text):
    return ' '.join(re.findall(r'[^\W_]+', text.casefold()))


def _has(pattern, text):
    return bool(re.search(r'\b(?:' + pattern + r')\b', text, re.I))


def _identity(name, text):
    if name == 'reddit' and _has(r'(?:on|via|to|from) reddit|reddit (?:users?|posts?|threads?|comments?|forums?)|subreddit', text):
        return False
    if name == 'rivian and volkswagen group technologies':
        return name in text or _has(r'rv tech|rivian (?:and )?(?:vw|volkswagen) (?:joint venture|jv)', text)
    if name in ('iceye us', 'tcl north america', 'nc america'):
        return name in text
    if name == 'playstation global':
        return _has('playstation', text)
    if name in _GENERIC:
        return _has(re.escape(name) + r' (?:s |inc |corp |corporation |llc )?(?:announc\w+|report\w+|partner\w+|acquir\w+|launch\w+|appoint\w+|earnings|revenue|results|ceo|opens?|raises?|expand(?:s|ed)?|introduc\w+|attributed|confirmed|secures?|layoffs?|files?)', text)
    return bool(name)  # Other facts already have an employer ID assigned upstream.


def _link(url):
    try:
        u = urlsplit(url)
        if (u.scheme != 'https' or not u.hostname or '.' not in u.hostname
                or u.username is not None or re.search(r'[\s<>\\]', url)):
            return None
        args = sorted((k, v) for k, v in parse_qsl(u.query) if not k.lower().startswith(
            ('utm_', 'gclid', 'fbclid')))
        return (u.netloc.lower().removeprefix('www.'), u.path.rstrip('/'), urlencode(args))
    except ValueError:
        return None


def _classify(row):
    text = row['text']
    topic = str(row.get('topic', '')).lower()
    topic = next((k for k, p in _TOPICS.items() if k == topic or _has(p, topic)),
                 next((k for k, p in _TOPICS.items() if _has(p, text)), 'other'))
    up, down = _has(_POS, text), _has(_NEG, text)
    if _has(_DISPUTE + r'|rumou?rs?|may|might|could|unconfirmed|not|no', text.split('. ')[0]):
        direction = 'unclear'
    elif up and down:
        direction = 'mixed'
    elif up or down:
        direction = 'positive' if up else 'adverse'
    else:
        direction = 'unclear' if topic == 'other' else 'neutral'
    return dict(row, topic=topic, direction=direction)


def review(name, candidates, *, as_of=None):
    """Return at most six dated facts and separate review leads. Never modify input."""
    today = date.fromisoformat(as_of) if as_of else datetime.now(timezone.utc).date()
    name = _words(name)
    rejected, events, unique = [], [], []
    duplicates = 0
    for raw in sorted(candidates, key=lambda r: (
            -(_ORDER.index(r['source']) if r.get('source') in _ORDER else len(_ORDER)),
            str(r.get('date')), len(str(r.get('text'))), str(r.get('url')), str(r.get('text'))), reverse=True):
        row = dict(raw)
        link = _link(row['url']) if isinstance(row.get('url'), str) else None
        try:
            day = date.fromisoformat(str(row['date'])[:10])
        except (ValueError, KeyError):
            rejected.append(dict(row, reason='missing_or_invalid_date'))
            continue
        if (not link or row.get('source') not in _ORDER or not isinstance(row.get('text'), str)
                or not row['text'].strip() or not 0 <= (today-day).days <= 730):
            rejected.append(dict(row, reason='invalid_or_outside_window'))
            continue
        row = _classify(row)
        text = _words(row['text'])
        words = set(text.split()) - _STOP
        disputed = _has(_DISPUTE, text)
        parent = _has(r'parent(?: company)?', _words(str(row.get('scope', ''))))
        identified = not parent and _identity(name, text)
        # Check disputed wording before collapsing similar headlines. A rebuttal
        # is a reason to review both claims, even if only one is a curated fact.
        for prior, key, when, title, tokens, denial in unique:
            nearby = abs((day-when).days) <= 30
            overlap = len(words & tokens)
            if (identified and disputed != denial and nearby and row['topic'] == prior['topic']
                    and overlap >= 2 and overlap >= .5 * min(len(words), len(tokens))):
                row['reason'] = prior['reason'] = 'conflicting_reports'
                continue
            numbers = {w for w in words if w.isnumeric()}
            other_numbers = {w for w in tokens if w.isnumeric()}
            similar = (numbers == other_numbers and overlap >= 4
                       and overlap >= .72 * len(words | tokens))
            if (link == key or (nearby and (text == title or similar))) and disputed == denial:
                prior.setdefault('also_seen', []).append({k: row[k] for k in ('url', 'date', 'source')})
                duplicates += 1
                break
        else:
            if not identified:
                row['reason'] = 'parent_company' if parent else 'check_employer'
            elif disputed:
                row.setdefault('reason', 'disputed_claim')
            elif row['source'] != 'fact':
                row.setdefault('reason', 'verify_' + row['source'])
            unique.append((row, link, day, text, words, disputed))

    eligible = []
    for row, *_ in unique:
        (rejected if 'reason' in row else eligible).append(row)
    seen = set()
    for row in sorted(eligible, key=lambda r: r['date'], reverse=True):
        row_key = (row['topic'], row['direction'])
        if len(events) < 6 and row_key not in seen:
            events.append(row)
            seen.add(row_key)
    for row in eligible:
        if row not in events:
            if len(events) < 6:
                events.append(row)
            else:
                rejected.append(dict(row, reason='additional_context'))
    return {'events': sorted(events, key=lambda r: r['date'], reverse=True),
            'review': rejected, 'duplicates': duplicates}
