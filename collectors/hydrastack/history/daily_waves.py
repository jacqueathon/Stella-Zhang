"""Daily website activity and separate, private quarterly evaluation."""
from collections import Counter, defaultdict
from seasonal import seasonal
from datetime import datetime
from zoneinfo import ZoneInfo
import json
import os
import subprocess
from pathlib import Path
from daily_history import rpc
from waves import evaluate, panel

HERE = Path(__file__).resolve().parent


def classify(pairs):
    raw = subprocess.run(['node', str(HERE / 'daily_roles.mjs')],
                         input=json.dumps(pairs), capture_output=True, text=True,
                         env={'PATH': os.environ['PATH']}, check=True, timeout=90)
    return json.loads(raw.stdout)


def activity(pairs):
    counts = Counter()
    for role, n in pairs:
        if type(n) is not int or n < 1 or type(role) is not int or not -1 <= role < 24:
            raise ValueError('Invalid title count')
        counts[role] += n
    total = sum(counts.values())
    if not total:
        raise ValueError('Empty employer')
    multi = [n for role, n in counts.items() if role >= 0 and n >= 2]
    return dict(total=total, matched=sum(multi), functions=len(multi),
                unknown=counts[-1])


def calculate(data):
    feed, history = data['feed'], data['history']
    if not feed or not history:
        raise ValueError('Missing input')
    titles = {t for r in feed for t, n in r['titles']}
    titles.update(t for r in history for t in r['new_titles'])
    ordered = sorted(titles)
    roles = dict(zip(ordered, [i for i, _ in classify([[t, 1] for t in ordered])], strict=True))
    rows = []
    for r in history:
        ids = [roles[t] for t in r['new_titles']]
        q = datetime.fromisoformat(r['quarter'])
        rows.append(dict(series=r['company_id']+'|'+r['source_type'],
                         q=4*q.year+(q.month-1)//3, covered=r['covered'],
                         roles=[i for i in ids if i >= 0], unclassified=ids.count(-1)))
    local = datetime.fromisoformat(data['at']).astimezone(ZoneInfo('America/Los_Angeles'))
    series = panel(rows)
    audit = evaluate(series, max(2027, local.year))
    samples = defaultdict(list)
    for record in data.get('samples', []):
        samples[record['employer']].append(record)
    sources = defaultdict(set)
    for entry, item in zip(history, rows):
        sources[entry['employer']].add(item['series'])
    summaries = []
    for row in feed:
        stats = activity([(roles[t], n) for t, n in row['titles']])
        name = row['employer']
        keys = sources[name]
        board = series[next(iter(keys))] if len(keys) == 1 else None
        outlook = seasonal(board, samples[name], local)
        summaries.append(dict(employer=name, observed=row['observed'], **stats,
                              seasonal=dict(year=2027, quarters=outlook)))
    return summaries, audit


def run(save):
    data = rpc('atlas_wave_input', {})
    summaries, audit = calculate(data)
    if save:
        count = rpc('save_atlas_activity', {'batch': summaries, 'stamp': data['at']})
        if count != len(summaries):
            raise RuntimeError('Summary count mismatch')
    print('Saved' if save else 'Preview', len(summaries), 'employers,',
          sum(x['total'] for x in summaries), 'ads.')
    print('Private evaluation:', audit['eligible_windows'], 'complete windows,',
          audit['unique_outcomes'], 'known outcomes,', len(audit['private_only']),
          'unpublished estimates.')
    for h, scores in audit['tests'].items():
        print('Horizon', h, scores)


if __name__ == '__main__':
    run(os.environ.get('SAVE') == 'true')
