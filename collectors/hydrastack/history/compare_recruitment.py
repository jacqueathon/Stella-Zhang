"""Join quarter-level leads to separate employer recruitment context without counting jobs."""
import json
from pathlib import Path
import sys
from collections import defaultdict
from review_gaps import norm


def compare(audit, facts, events):
    cities = defaultdict(set)
    for f in facts:
        cities[f['employer'],f['q']].add(norm(f['place'].split(',')[0]))
    grouped = defaultdict(set)
    for employer, q, day, city, kind in events:
        grouped[employer,q].add((city,kind))
    seen = set()
    for row in audit:
        key = (row['employer'],row['q'])
        if key in seen or key not in cities:
            raise ValueError('Mismatched review')
        seen.add(key)
        region = grouped[key]
        local = {(city,kind) for city,kind in region if city in cities[key]}
        yield dict(row,context='City match' if local else 'Region only' if region else 'None',
                   channels=sorted({kind for _,kind in (local or region)}))
    if seen != cities.keys():
        raise ValueError('Incomplete review')


if __name__ == '__main__':
    def load(f):
        return json.loads(Path(f).read_text())
    review, gaps, *sources = sys.argv[1:]
    if not sources:
        raise ValueError('Provide PERM outputs')
    print(json.dumps(list(compare(load(review),load(gaps),
                                  (e for f in sources for e in load(f)))),indent=2))
