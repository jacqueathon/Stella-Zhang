"""Read only public UCI event pages. No credentials, profile lookups or writes."""
from collections import defaultdict
from fnmatch import fnmatchcase
from html.parser import HTMLParser
from itertools import zip_longest
import re
import sys
import time
from urllib import request, robotparser
from urllib.parse import unquote, urlsplit

AGENT = 'HydraStackDiscovery/2.0 (public event archive)'
HOSTS = ('merage.uci.edu', 'ics.uci.edu')
MAX_PAGES = 24
MAX_BYTES = 2_000_000
EVENT = re.compile(
    r'https://(?:merage\.uci\.edu/events/20[0-9]{2}/(?:0[1-9]|1[0-2])/[A-Za-z0-9_-]{1,180}\.html'
    r'|ics\.uci\.edu/event/[A-Za-z0-9_-]{1,180}/)'
)


def allowed_event(url):
    return isinstance(url, str) and EVENT.fullmatch(url) is not None


def _permitted(rules, url):
    if not rules or not rules.can_fetch(AGENT, url):
        return False
    # Python's robotparser uses literal prefix matching on older runners.
    # Honour * and the terminal $ without turning /*-thank-you.html$ into /.
    path = urlsplit(url).path
    for entry in [rules.default_entry, *rules.entries]:
        if not entry or not entry.applies_to(AGENT):
            continue
        for rule in entry.rulelines:
            if rule.allowance:
                continue
            pattern = unquote(rule.path).replace('[', '[[]').replace('?', '[?]')
            pattern = pattern[:-1] if pattern.endswith('$') else pattern + '*'
            if fnmatchcase(path, pattern):
                return False
    return True


class NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def _download(url):
    if not allowed_event(url) and url not in {
        'https://' + host + path for host in HOSTS for path in ('/robots.txt', '/events/', '/sitemap.xml')
    }:
        raise ValueError('Unapproved source')
    types = ('text/html', 'application/xhtml+xml')
    if url.endswith('/robots.txt'):
        types = ('text/plain',)
    elif url.endswith('/sitemap.xml'):
        types = ('application/xml', 'text/xml')
    req = request.Request(url, headers={'User-Agent': AGENT, 'Accept': ', '.join(types)})
    opener = request.build_opener(NoRedirect())
    with opener.open(req, timeout=12) as response:
        if (response.status != 200 or response.geturl() != url or response.headers.get_content_type() not in types
                or response.headers.get('Content-Encoding', 'identity').lower() != 'identity'
                or int(response.headers.get('Content-Length', '0')) > MAX_BYTES):
            raise ValueError('Unexpected response')
        data = response.read(MAX_BYTES + 1)
        if len(data) > MAX_BYTES:
            raise ValueError('Response too large')
        return data.decode('utf-8-sig')


class _Listing(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []

    def handle_starttag(self, tag, attrs):
        if tag == 'a':
            self.links.append(dict(attrs).get('href') or '')


def _discover(origin, listing, sitemap):
    parser = _Listing()
    if listing:
        try:
            parser.feed(listing)
        except (ValueError, AssertionError):
            pass
    if sitemap:
        parser.links.extend(re.findall(r'<loc>\s*([^<\s]{1,300})\s*</loc>', sitemap))
    for href in parser.links:
        # Never normalise traversal, encoded paths or protocol-relative URLs.
        if href.startswith('/'):
            href = origin + href
        elif not href.startswith('https://'):
            href = origin + '/events/' + href
        if href.startswith(origin + '/') and allowed_event(href):
            yield href


def _rotated(groups, day):
    # Give every available archive year a turn, including ICS's undated paths.
    buckets = []
    for key in sorted(groups):
        urls = sorted(groups[key])
        start = day % len(urls)
        buckets.append(urls[start:] + urls[:start])
    if buckets:
        offset = day % len(buckets)
        for batch in zip_longest(*(buckets[offset:] + buckets[:offset])):
            yield from filter(None, batch)


def public_pages(seeds, today, *, fetcher=None, delay=1.0, max_pages=MAX_PAGES):
    """Yield (url, html), seeds first. At most 24 event attempts and 6 control requests.

    A test fetcher takes a URL and returns decoded text. The extractor checks the
    exact event date. Month hints here only avoid clearly out-of-window requests.
    """
    if type(max_pages) is not int:
        raise ValueError('Expected integer event limit')
    remaining = max(0, min(MAX_PAGES, max_pages))
    if not remaining:
        return
    fetch = fetcher if fetcher is not None else _download
    if fetcher is None:
        delay = max(1.0, delay)
    policy, seen = {}, set()
    stats = {h: dict(requests=0, errors=0, pages=0) for h in HOSTS}
    first = (today.year - 5, today.month)
    last = (today.year, today.month)

    def get(host, path):
        nonlocal remaining
        url = 'https://' + host + path
        counts = stats[host]
        try:
            if path != '/robots.txt':
                rules = policy.get(host)
                if not _permitted(rules, url):
                    return None
                rate = rules.request_rate(AGENT)
                pause = max(delay, rules.crawl_delay(AGENT) or 0, rate.seconds / rate.requests if rate else 0)
                if pause > 15:
                    return None
                if pause:
                    time.sleep(pause)
            if allowed_event(url):
                remaining -= 1
            counts['requests'] += 1
            body = fetch(url)
            if (not isinstance(body, str) or len(body.encode('utf-8')) > MAX_BYTES
                    or re.search(r'[\x00-\x08\x0b\x0e-\x1f]', body)):
                raise ValueError('Invalid body')
            return body
        except Exception:
            counts['errors'] += 1
            return None

    def candidate(url):
        if not allowed_event(url) or url in seen:
            return False
        seen.add(url)
        if url.startswith('https://merage.'):
            month = tuple(map(int, url.split('/')[4:6]))
            return first <= month <= last
        return True

    def event(url):
        host, path = url[8:].split('/', 1)
        html = get(host, '/' + path)
        if html:
            stats[host]['pages'] += 1
            yield url, html

    for host in HOSTS:
        text = get(host, '/robots.txt')
        if not text or not re.search(r'(?im)^[ \t]*user-agent[ \t]*:[ \t]*[^#\s]', text):
            continue
        try:
            rules = robotparser.RobotFileParser()
            rules.parse(text.splitlines())
            # Older versions of robotparser match the first rule. If rules
            # overlap, err on the side of skipping the page.
            entries = [entry for entry in [rules.default_entry, *rules.entries] if entry]
            for entry in entries:
                entry.rulelines.sort(key=lambda line: line.allowance)
            if entries:
                policy[host] = rules
        except ValueError:
            stats[host]['errors'] += 1

    for url in seeds:
        if not remaining:
            break
        if candidate(url):
            yield from event(url)
    if remaining:
        groups = defaultdict(list)
        for host in HOSTS:
            for url in _discover('https://' + host, get(host, '/events/'), get(host, '/sitemap.xml')):
                if candidate(url):
                    groups[url.split('/')[4] if host == HOSTS[0] else 'ics'].append(url)
        for url in _rotated(groups, today.toordinal()):
            if not remaining:
                break
            yield from event(url)
    for host, counts in stats.items():
        print(host, counts, file=sys.stderr)
