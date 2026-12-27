"""Render a private, single-statement snapshot. Never commit the output."""
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent


def render(data):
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
    packet = dict(roster=roster, as_of=data['as_of'], notes=facts,
                  workforce=json.loads((HERE / 'workforce.json').read_text()))
    # Hex avoids quoting or interpreting employer text as SQL.
    return (HERE / 'snapshot.sql').read_text().replace('PACK_HEX', json.dumps(packet).encode().hex())


if __name__ == '__main__':
    if len(sys.argv) != 1:
        raise SystemExit("Review links are no longer imported")
    print(render(json.load(sys.stdin)))
