"""Render a private, single-statement snapshot. Never commit the output."""
import json
import sys
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent


def validate(links, names):
    patterns = {
        'reddit': r'https://www[.]reddit[.]com/r/\w+/comments/[a-z0-9]+',
        'glassdoor': r'https://www[.]glassdoor[.]com/Reviews/[A-Za-z0-9%_.-]+[.]htm'
    }
    if not isinstance(links, dict) or not set(links) <= names:
        raise ValueError('Unrecognised name')
    for sources in links.values():
        for source, urls in sources.items():
            if source not in patterns or not isinstance(urls, list) or len(urls)>3:
                raise ValueError('Unexpected source or link count')
            if any(not re.fullmatch(patterns[source], url) for url in urls):
                raise ValueError('Invalid public link')
    return links


def render(data, links=None):
    roster = [{'name': r['name'], 'titles': r['titles']}
              for r in data['employers'] if r['titles']]
    if len(roster) != 95 or len({r['name'] for r in roster}) != 95:
        raise ValueError('Expected 95 distinct eligible employers')
    notes = json.loads((HERE.parent / 'story/notes.json').read_text())
    labels = {
        'results': 'The Trade Desk|DoorDash|Figma|Reddit|Match Group|ZipRecruiter|MediaAlpha|Viant Technology|FIGS|Experian|Rexford Industrial|Veeva Systems',
        'organisation': 'Mach Industries|Zoox|Hadrian',
        'products': 'Verkada|Discord|OpenX|PlayStation Global|Restaurant365|Saviynt'
    }
    facts = {name: dict(topic=topic, **{k: notes[name][k] for k in
             ('date', 'source', 'url', 'fact')})
             for topic, names in labels.items() for name in names.split('|')}
    packet = dict(links=validate(links or {}, {r["name"] for r in roster}), roster=roster, as_of=data['as_of'], notes=facts,
                  workforce=json.loads((HERE / 'workforce.json').read_text()))
    # Hex avoids quoting or interpreting employer text as SQL.
    return (HERE / 'snapshot.sql').read_text().replace('PACK_HEX', json.dumps(packet).encode().hex())


if __name__ == '__main__':
    links = json.loads(Path(sys.argv[1]).read_text()) if len(sys.argv) == 2 else {}
    print(render(json.load(sys.stdin), links))
