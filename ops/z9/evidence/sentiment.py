"""Aggregate consented, structured responses. No text or identifiers in output."""
from collections import Counter, defaultdict
from datetime import date, timedelta
import re

TOPICS = {'management', 'workload', 'progression', 'pay', 'culture', 'flexibility', 'stability'}
FIELDS = {'employer', 'token', 'date', 'topic', 'rating', 'consent', 'employment'}


def aggregate(rows, roster, today):
    # One random survey token per respondent and employer, assigned upstream.
    seen = set()
    groups = defaultdict(Counter)
    for row in rows:
        if set(row) != FIELDS or row['consent'] is not True:
            raise ValueError('Unexpected data or missing consent')
        if row['employment'] not in ('current', 'former') or row['employer'] not in roster:
            raise ValueError('Check employer and relationship')
        if not re.fullmatch('[a-f0-9]{32}', row['token']):
            raise ValueError('Expected opaque respondent token')
        if row['topic'] not in TOPICS or row['rating'] not in ('positive', 'mixed', 'negative'):
            raise ValueError('Unexpected category')
        if not today-timedelta(days=89) <= date.fromisoformat(row['date']) <= today:
            continue
        key = row['employer'], row['topic']
        if (*key, row['token']) in seen:
            raise ValueError('Duplicate response')
        seen.add((*key, row['token']))
        groups[key][row['rating']] += 1
    return [dict(employer=e, topic=t, source='opt-in survey', through=today.isoformat(),
                 days=90, respondents=sum(c.values()), counts=dict(c))
            for (e, t), c in sorted(groups.items()) if sum(c.values()) >= 10]
