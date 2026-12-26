"""Offline retrospective posting-volume benchmark. Never publishes predictions."""
import argparse
import json
from collections import defaultdict
from pathlib import Path
from statistics import mean
from import_licensed_counts import validated


def wave(value, prior):
    # Exploratory threshold frozen before evaluation.
    return int(value >= max(prior + 5, prior * 1.25))


def evaluate(rows):
    series = defaultdict(dict)
    for employer, date, count, scope, ref in rows:
        data = series[employer, scope]
        q = date.year*4 + (date.month-1)//3
        if q in data:
            raise ValueError('Choose a single revision per employer, quarter and scope')
        data[q] = count
    report = []
    for (name, scope), data in sorted(series.items()):
        for year in (2025, 2026):
            folds = []
            for q in range(4*year, 4*year+4):
                if q not in data or any(i not in data for i in range(q-8,q)):
                    continue
                seasonal = mean([data[q-4], data[q-8]])
                past = [wave(data[i], data[i-1]) for i in range(q-7,q)]
                # Laplace smoothing prevents certainty from a single seasonal example.
                seasonal_wave = (1 + wave(data[q-4], data[q-5])) / 3
                folds.append(dict(quarter=q%4+1, actual=data[q],
                                  seasonal=seasonal, previous=data[q-1],
                                  wave=wave(data[q], data[q-1]),
                                  seasonal_wave=seasonal_wave, base_wave=(1+sum(past))/9))
            result = dict(employer=name, scope=scope, year=year, folds=folds,
                          status='scored' if folds else 'insufficient contiguous history')
            for method in ['seasonal','previous']:
                result[method+'_mae'] = mean(abs(f['actual']-f[method])
                                              for f in folds) if folds else None
            for method in ['seasonal_wave','base_wave']:
                result[method+'_brier'] = mean((f['wave']-f[method])**2
                                                for f in folds) if folds else None
            report.append(result)
    return report


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('file', type=Path)
    rows = list(validated(parser.parse_args().file))
    if not rows:
        parser.error('Empty export')
    print(json.dumps(evaluate(rows), indent=2))
