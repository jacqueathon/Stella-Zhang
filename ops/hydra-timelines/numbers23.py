"""Neutral, source-backed comparisons for a V2.2 financial report."""
from calendar import monthrange
from datetime import date
from decimal import Decimal, ROUND_HALF_UP
from math import isfinite


def _label(d):
    return f'{d.day} {d:%B %Y}'


def _matching(new, old):
    start, end = new
    prior_start, prior_end = old
    if end.year != prior_end.year + 1 or start <= prior_end:
        return False
    # A calendar month can have a different final day in a leap year.
    calendar = (start.day == prior_start.day == 1 and start.month == prior_start.month
                and end.month == prior_end.month
                and all(d.day == monthrange(d.year, d.month)[1] for d in (end, prior_end)))
    # Match 13-week fiscal quarters over either 52 or 53 weeks. Do not
    # compare a 14-week period against a 13-week one.
    weekly = (end - start == prior_end - prior_start and (end - start).days + 1 in (91, 98)
              and (end - prior_end).days in (364, 371))
    return calendar or weekly


def _usable(metric, sources, end, cutoff):
    value = metric.get('value')
    refs = metric.get('sources', [])
    method = metric.get('method')
    if (metric.get('unit') != 'USD' or type(value) not in (int, float)
            or not isfinite(value) or method not in ('reported', 'derived')
            or len(refs) not in ((1,) if method == 'reported' else (2, 4))):
        return False
    for i, ref in enumerate(refs):
        idx = ref.get('ref')
        if type(idx) is not int or not 0 <= idx < len(sources):
            return False
        source = sources[idx]
        try:
            filed = date.fromisoformat(source['filed'])
        except (KeyError, TypeError, ValueError):
            return False
        if filed > cutoff or (i == 0 and filed < end) or not source.get('url', '').startswith('https://'):
            return False
    return True


def _money(value):
    sign = '−' if value < 0 else ''
    if value % 1000:
        return f'{sign}US${abs(value):,}'
    amount = f'{abs(value) / 1_000_000:,.3f}'.rstrip('0').rstrip('.')
    return f'{sign}US${amount}m'


def compare(report, as_of):
    """Return latest-quarter prose, reversible year-on-year comparisons and caveats."""
    cutoff = date.fromisoformat(as_of) if isinstance(as_of, str) else as_of
    notes, comparisons = [], []
    result = dict(text=None, comparisons=comparisons, notes=notes)
    if not report or report.get('scope') != 'issuer' or not report.get('quarters'):
        return result
    if report.get('upstream_status') in ('blocked', 'deferred', 'error', 'absent', 'pending', 'no_quarters'):
        notes.append('The latest SEC refresh was incomplete. Figures use stored filings and releases.')
    if report.get('ir_status') in ('unavailable', 'blocked', 'partial', 'error'):
        notes.append('The latest investor relations collection was incomplete.')
    conflicts = report.get('conflicts') or []
    if conflicts:
        notes.append('The source ledger flags discrepancies. Affected figures are excluded from comparisons.')
    try:
        dates = [(date.fromisoformat(q['start']), date.fromisoformat(q['end'])) for q in report['quarters']]
    except (KeyError, TypeError, ValueError):
        notes.append('The reporting dates need verification.')
        return result
    ix = sorted(range(len(dates)), key=lambda i: dates[i][1], reverse=True)
    if (any(not 80 <= (end - start).days + 1 <= 100 for start, end in dates)
            or any(dates[i][0] <= dates[j][1] for i, j in zip(ix, ix[1:]))):
        notes.append('The reporting periods overlap or have inconsistent lengths.')
        return result
    latest = dates[ix[0]]
    if not 0 <= (cutoff - latest[1]).days <= 200:
        notes.append('No quarter ending within the last 200 days is available for comparison.')
        return result
    matches = [i for i in ix[1:] if _matching(latest, dates[i])]
    if len(matches) != 1:
        notes.append('No comparable year-earlier quarter was identified.')
        return result
    indices = (ix[0], matches[0])
    current_end, prior_end = [dates[i][1] for i in indices]
    labels = {'revenue': 'Revenue', 'operating_income': 'Operating income',
              'net_income': 'Net income', 'rd': 'Research and development spending'}
    prose = {}
    derived = False
    for key, label in labels.items():
        if any(c.get('end') in (str(current_end), str(prior_end))
               and c.get('metric', key) == key for c in conflicts):
            continue
        pair = [report['quarters'][i]['metrics'].get(key, {}) for i in indices]
        if not all(_usable(m, report.get('sources', []), dates[i][1], cutoff)
                   for m, i in zip(pair, indices)):
            continue
        current, prior = [m['value'] for m in pair]
        calculated = any(m['method'] == 'derived' for m in pair)
        derived |= calculated
        change = None
        if current >= 0 and prior > 0 and not calculated:
            ratio = (Decimal(str(current)) / Decimal(str(prior)) - 1) * 100
            change = float(ratio.quantize(Decimal('0.1'), rounding=ROUND_HALF_UP))
        comparisons.append(dict(metric=key, current_end=str(current_end), prior_end=str(prior_end),
                                current=current, prior=prior, unit='USD', change_pct=change))
        amounts = [('a calculated ' if m['method'] == 'derived' else '') + _money(m['value'])
                   for m in pair]
        prose[key] = (f'{label} was {amounts[0]} for the quarter ended {_label(current_end)}, '
                      f'compared with {amounts[1]} for the quarter ended {_label(prior_end)}.',
                      f'{label} was {amounts[0]} and {amounts[1]} respectively.')
    if derived or any(m.get('method') == 'derived' for q in report['quarters']
                      for m in q['metrics'].values()):
        notes.append('Calculated fourth-quarter figures in the history use the full year less the first nine months.')
    if prose:
        ordered = [prose[k] for k in ('revenue', 'rd', 'operating_income', 'net_income') if k in prose]
        result['text'] = ' '.join(choices[i] for i, choices in enumerate(ordered[:2]))
    else:
        notes.append('No comparable USD figures with dated sources were available.')
    return result
