"""Evidence for the 2027 sidebar. No probabilities or model votes."""
from collections import defaultdict
from waves import wave, window


def seasonal(board, samples, as_of, year=2027):
    # Calendar quarter indices share the board panel's Pacific convention.
    current = as_of.year*4 + (as_of.month-1)//3
    result = {}
    for quarter in range(1, 5):
        target = year*4 + quarter-1
        if current >= target:
            continue
        prior = [target-8, target-4]
        if board is not None and prior[-1] < current:
            outcomes = [wave(window(board, q-1), board.get(q)) for q in prior]
            if None not in outcomes:
                result[quarter] = dict(kind='observed', hits=sum(outcomes))
                continue
        # A partial archive supports planning only. Never infer a negative from absence.
        by_source = defaultdict(dict)
        for row in samples:
            q = row['y']*4 + row['q']-1
            if q in prior and q < current:
                by_source[row['provider']][q] = row
        if not by_source:
            continue
        # Prefer repeated coverage, then recency, then a stable source tie-break.
        source = min(by_source, key=lambda k: (-len(by_source[k]), -max(by_source[k]), k))
        records = [by_source[source][q] for q in sorted(by_source[source])]
        result[quarter] = dict(kind='sample', periods=[
            [r['y'], r['ads'], r['groups'], r['multi']] for r in records])
    return result
