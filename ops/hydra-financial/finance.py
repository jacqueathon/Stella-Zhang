"""Quarterly USD facts for one SEC issuer, with filing-level provenance.

Flows may be reported for a quarter or derived for Q4 only. Point-in-time
values can decorate an established quarter, never create one on their own.
"""
from collections import defaultdict
from datetime import date, timedelta
from decimal import Decimal
import re

# Do not merge different taxonomy concepts in a subtraction, even where
# the display metric is the same. SG&A is not a proxy for sales and marketing.
FLOWS = {
    'revenue': ('RevenueFromContractWithCustomerExcludingAssessedTax', 'Revenues', 'SalesRevenueNet'),
    'net_income': ('NetIncomeLoss',),
    'operating_income': ('OperatingIncomeLoss',),
    'rd': ('ResearchAndDevelopmentExpense',),
    'sales_marketing': ('SellingAndMarketingExpense',),
    'capex': ('PaymentsToAcquirePropertyPlantAndEquipment',),
    'stock_comp': ('ShareBasedCompensation',),
}
POINTS = {
    'cash': ('CashAndCashEquivalentsAtCarryingValue',),
    'long_term_debt': ('LongTermDebtNoncurrent',),
    'headcount': ('EntityNumberOfEmployees', 'NumberOfEmployees'),
}
TAGS = {tag: (name, rank) for name, tags in (FLOWS | POINTS).items()
        for rank, tag in enumerate(tags)}
DAY = timedelta(days=1)


def _date(s):
    if not isinstance(s, str) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}', s):
        raise ValueError('ISO date required')
    return date.fromisoformat(s)


def _issuer(cik):
    if not re.fullmatch('[0-9]{1,10}', str(cik)) or int(cik) == 0:
        raise ValueError('Invalid issuer')
    return int(cik)


def _fact(row, tag, cik, cutoff, stored=False):
    try:
        end, filed = _date(row['end']), _date(row['filed'])
        value, acc, form = row['val'], row['accn'], row['form']
        if ((form not in ('10-Q', '10-Q/A', '10-K', '10-K/A')
             and not (stored and form=='stored_quarter')) or not end <= filed <= cutoff
                or not re.fullmatch('[0-9]{10}-[0-9]{2}-[0-9]{6}', acc)
                or type(value) not in (float, int) or not abs(value) < 10**16):
            return
        metric = TAGS[tag][0]
        point = metric in POINTS
        if point:
            if row.get('start') or (metric == 'headcount' and (value < 0 or int(value) != value)):
                return
            start, kind = None, 'point'
        else:
            start = _date(row['start'])
            days = (end-start).days + 1
            if 80 <= days <= 100:
                kind = 'quarter'
            elif 260 <= days <= 286 and form.startswith('10-Q'):
                kind = 'nine'
            elif 350 <= days <= 378 and form.startswith('10-K'):
                kind = 'year'
            else:
                return
        url = f'https://www.sec.gov/Archives/edgar/data/{cik}/{acc.replace("-", "")}/{acc}-index.htm'
        source = dict(url=url, tag=tag, filed=str(filed), accession=acc, form=form,
                      end=str(end), value=value)
        if start:
            source['start'] = str(start)
        return (kind, start, end, tag), source
    except (KeyError, TypeError, ValueError, OverflowError):
        return


def _latest(sources):
    # A filing can repeat a context. Never guess between conflicting values.
    key = lambda s: (s['filed'], s['form'].endswith('/A'), s['accession'])
    last = max(sources, key=key)
    if any(s['value'] != last['value'] for s in sources if key(s) == key(last)):
        return None
    return last


def _offset(start, end, tag, annual, facts):
    """Prefer a reported nine-month flow. Otherwise require three adjacent quarters."""
    def comparable(key):
        # If a later comparison changed, do not mix it with an older annual basis.
        current = facts[key]
        return current and current['filed'] <= annual['filed']

    nine = [k for k in facts if k[0] == 'nine' and k[1] == start and k[3] == tag]
    if nine:
        if len(nine) != 1 or not comparable(nine[0]):
            return
        split, parts = nine[0][2], [facts[nine[0]]]
    else:
        split, parts = start-DAY, []
        for _ in range(3):
            match = [k for k in facts if k[0] == 'quarter' and k[1] == split+DAY and k[3] == tag]
            if len(match) != 1 or not comparable(match[0]):
                return
            split = match[0][2]
            parts.append(facts[match[0]])
    if 260 <= (split-start).days+1 <= 286 and 80 <= (end-split).days <= 100:
        return split+DAY, parts


def _normalise(rows, cik, cutoff, stored=False):
    groups = defaultdict(list)
    for tag, row in rows:
        parsed = _fact(row, tag, cik, cutoff, stored)
        if parsed:
            key, source = parsed
            groups[key].append(source)
    facts = {k: _latest(v) for k, v in groups.items()}
    offsets = dict(facts)
    # A later filing often repeats the same number for comparison. Preserve
    # an earlier, equivalent source for the annual reconciliation if available.
    for k, v in facts.items():
        if v and k[0] in ('nine', 'quarter'):
            earlier = [s for s in groups[k] if s['value'] != v['value']]
            changed = max((s['filed'] for s in earlier), default='')
            offsets[k] = min((s for s in groups[k] if s['filed'] > changed and s['value'] == v['value']),
                             key=lambda s: s['filed'], default=v)

    slots = defaultdict(dict)
    points = defaultdict(list)

    def put(bucket, tag, value, sources):
        metric, rank = TAGS[tag]
        priority = (len(sources) == 1, sources[0]['filed'], -rank)
        if metric not in bucket or bucket[metric][0] < priority:
            bucket[metric] = priority, dict(value=value, unit='people' if metric == 'headcount' else 'USD',
                                           method='reported' if len(sources) == 1 else 'derived',
                                           sources=sources)

    reported = set()
    for (kind, start, end, tag), source in facts.items():
        if kind == 'quarter':
            reported.add((end, TAGS[tag][0]))
            if source:
                put(slots[start, end], tag, source['value'], [source])
        elif kind == 'point' and source:
            points[end].append((tag, source))
    for (kind, start, end, tag), source in facts.items():
        if kind != 'year' or not source or (end, TAGS[tag][0]) in reported:
            continue
        offset = _offset(start, end, tag, source, offsets)
        if not offset:
            continue
        q4, parts = offset
        result = Decimal(str(source['value'])) - sum(Decimal(str(p['value'])) for p in parts)
        if abs(result) >= 10**16:
            continue
        value = int(result) if result == int(result) else float(result)
        put(slots[q4, end], tag, value, [source, *parts])

    output = []
    next_start = None
    for start, end in sorted(slots, key=lambda pair: pair[::-1], reverse=True):
        if next_start and end >= next_start:
            continue
        bucket = slots[start, end]
        for tag, point in points[end]:
            put(bucket, tag, point['value'], [point])
        output.append(dict(start=str(start), end=str(end),
                           metrics={k: m for k, (_, m) in sorted(bucket.items())}))
        next_start = start
        if len(output) == 12:
            break
    return output


def parse_sec(data, cik, as_of):
    """Accept only CompanyFacts for this issuer. Missing or unusable facts yield []."""
    cik = _issuer(cik)
    if _issuer(data.get('cik')) != cik:
        raise ValueError('Issuer mismatch')
    raw = data.get('facts') or {}

    def rows():
        for tag, (metric, _) in TAGS.items():
            taxonomy = 'dei' if tag == 'EntityNumberOfEmployees' else 'us-gaap'
            units = raw.get(taxonomy, {}).get(tag, {}).get('units', {})
            for row in units.get('people' if metric == 'headcount' else 'USD', []):
                yield tag, row
    return _normalise(rows(), cik, _date(as_of))


def from_cache(rows, cik, as_of):
    """Read hs_market's SEC rows, recomputing period types from dates."""
    cik = _issuer(cik)

    def cached():
        for row in rows:
            try:
                f = row['facts']
                if _issuer(f['cik']) != cik:
                    continue
                for tag, value in f['usd'].items():
                    if tag in TAGS and TAGS[tag][0] in FLOWS:
                        yield tag, dict(start=f['start'], end=row['period'], accn=row['accn'],
                                        form=f['form'], filed=f['filed'], val=value)
            except (AttributeError, KeyError, ValueError, TypeError):
                continue
    return _normalise(cached(), cik, _date(as_of), stored=True)
