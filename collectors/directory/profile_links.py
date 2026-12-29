"""Bind public LinkedIn profile links to existing directory rows. No network access."""
from collections import defaultdict
from dataclasses import dataclass, field
from html.parser import HTMLParser
import re


PROFILE = re.compile(
    r'https://(?:(?:www|[a-z]{2})\.)?linkedin\.com/in/([a-z0-9_-]{1,100})/?(?:[?#][^\x00-\x20\x7f\\]*)?',
    re.ASCII | re.IGNORECASE,
)


def canonical(value):
    if not isinstance(value, str) or not value.isascii():
        return None
    match = PROFILE.fullmatch(value)
    return 'https://www.linkedin.com/in/' + match[1] if match else None


def normal(value):
    return ' '.join(value.casefold().split()) if isinstance(value, str) else ''


def person_links(person):
    # Only identity properties directly on the Person. Never follow references or links.
    for key in ('sameAs', 'url', '@id'):
        values = person.get(key)
        for value in values if isinstance(values, list) else [values]:
            link = canonical(value.get('@id') if isinstance(value, dict) else value)
            if link:
                yield link


def leadership_people(nodes, company):
    for node in nodes:
        yield node
        if normal(node.get('name')) == company:
            for field in ('employee', 'member', 'founder'):
                people = node.get(field, [])
                for person in people if isinstance(people, list) else [people]:
                    if isinstance(person, dict):
                        yield person


class ProfileClaims:
    """Withhold conflicting claims, even across pages, without removing any people."""
    def __init__(self):
        self.links = defaultdict(set)
        self.owners = defaultdict(set)
        self.evidence = {}

    def add(self, row, links):
        for link in links:
            key = link.casefold()
            self.links[row['id']].add(key)
            self.owners[key].add(row['id'])
            self.evidence.setdefault((row['id'], row['source_url'], normal(row['title']), key), link)

    def apply(self, rows):
        for row in rows:
            keys = self.links[row['id']]
            if len(keys) == 1:
                key, = keys
                link = self.evidence.get((row['id'], row['source_url'], normal(row['title']), key))
                if link and len(self.owners[key]) == 1:
                    row['linkedin_url'] = link

    def leadership(self, rows, nodes):
        # Match a Person to an existing name AND role on the employer's page.
        # Never add authors, attendees or other new people from metadata.
        index = {(normal(r['name']), normal(r['title'])): r for r in rows}
        if not index:
            return
        company = normal(next(iter(index.values()))['company'])
        for node in leadership_people(nodes, company):
            types = node.get('@type')
            if not (types == 'Person' or isinstance(types, list) and 'Person' in types):
                continue
            row = index.get((normal(node.get('name')), normal(node.get('jobTitle'))))
            if not row:
                continue
            if 'worksFor' in node:
                org = node['worksFor']
                if normal(org.get('name') if isinstance(org, dict) else org) != normal(row['company']):
                    continue
            self.add(row, person_links(node))

    def cards(self, rows, body):
        if rows and 'linkedin.com/in/' in body.lower():
            parser = Cards(rows, self)
            parser.feed(body)
            parser.close()


CONTAINERS = {'article', 'section', 'li', 'div', 'tr', 'figure'}
SKIP = {'header', 'nav', 'footer', 'menu', 'script', 'style', 'noscript', 'template', 'svg'}
VOID = set('area base br col embed hr img input link meta param source track wbr'.split())
CHROME = re.compile(r'footer|menu|navbar|navigation|contentinfo|social[-_ ]?(?:links|icons)|share', re.I)
GENERIC = {'', 'linkedin', 'linkedin profile', 'view linkedin profile', 'view on linkedin'}


@dataclass
class Frame:
    tag: str
    blocked: bool
    text: str = ''
    links: list = field(default_factory=list)
    href: str = ''
    labels: tuple = ()


class Cards(HTMLParser):
    """Only a complete, single name/title card can own an icon or profile anchor."""
    def __init__(self, rows, claims):
        super().__init__()
        self.claims = claims
        self.matches = defaultdict(dict)
        self.stack = []
        for row in rows:
            name, title, company = (normal(row[k]) for k in ('name', 'title', 'company'))
            for sep in (' ', ', '):
                for suffix in ('', ' ' + company, ', ' + company, ' at ' + company):
                    self.matches[name + sep + title + suffix][row['id']] = row

    def handle_starttag(self, tag, attrs):
        if tag in VOID:
            return
        attributes = dict(attrs)
        context = ' '.join(attributes.get(k) or '' for k in ('role', 'id', 'class'))
        blocked = (tag in SKIP or 'hidden' in attributes or normal(attributes.get('aria-hidden')) == 'true'
                   or bool(CHROME.search(context))
                   or bool(self.stack and self.stack[-1].blocked))
        frame = Frame(tag, blocked)
        if tag == 'a' and not blocked and len(attributes) == len(attrs):
            frame.href = canonical(attributes.get('href'))
            frame.labels = tuple(normal(attributes.get(k)) for k in ('aria-label', 'title'))
        self.stack.append(frame)

    def handle_data(self, data):
        if self.stack and not self.stack[-1].blocked:
            frame = self.stack[-1]
            frame.text = (frame.text + ' ' + data)[:600]

    def handle_endtag(self, tag):
        if tag in VOID or not self.stack:
            return
        frame = self.stack.pop()
        if frame.tag != tag:
            self.stack.clear()  # Never transfer a link through malformed markup.
            return
        if frame.blocked:
            return
        text = normal(frame.text)
        if frame.href:
            frame.links.append((frame.href, (*frame.labels, text)))
            if text in GENERIC:
                text = ''
        elif tag in {'a', 'button'} and text in {'read bio', 'read more', 'view bio', 'view biography'}:
            text = ''
        if tag in CONTAINERS:
            matches = self.matches.get(text, {})
            if len(matches) == 1:
                row, = matches.values()
                name = normal(row['name'])
                valid = GENERIC | {name, name + ' on linkedin', 'linkedin profile for ' + name,
                                   'linkedin profile of ' + name, name + ' linkedin',
                                   'view ' + name + ' on linkedin', name + "'s linkedin profile",
                                   name + '’s linkedin profile'}
                if frame.links and all(label in valid for _, labels in frame.links for label in labels):
                    self.claims.add(row, (link for link, _ in frame.links))
                if frame.links or tag in {'article', 'li', 'tr', 'figure'}:
                    # A neighbouring card or page-level anchor cannot own this person.
                    text, frame.links = '[closed card]', []
        if self.stack:
            parent = self.stack[-1]
            parent.text = (parent.text + ' ' + text)[:600]
            parent.links.extend(frame.links)
