import unittest
import recover
from urllib.error import HTTPError

row = dict(id='11111111-1111-4111-8111-111111111111', title='Analyst',
           company_name='Example, Inc.', date_posted=1768000000,
           url='https://example.org/job/1?token=no', locations=['Irvine, CA'])
plan = dict(slot=dict(provider='New-Grad-Positions', cutoff='2026-03-15',
                      q='2026-01-01'), targets={'Example': ['exampleinc']})
commit = dict(sha='a'*40, commit=dict(committer=dict(date='2026-03-14T00:00:00Z')))


class Recovery(unittest.TestCase):
    def test_replay(self):
        result = recover.snapshot(plan, lambda p: [commit] if 'commits?' in p else [
            row, dict(row, company_name='Example'), dict(row, date_posted=1760000000),
            dict(row, date_posted=1790000000), dict(row, locations=[])])
        self.assertEqual(len(result['rows']), 1)
        self.assertEqual(result['rows'][0]['url'], 'https://example.org/job/1')
        self.assertEqual(result['rows'][0]['reported'], '2026-01-09')

    def test_missing(self):
        self.assertEqual(recover.snapshot(plan, lambda _: [])['error'], 'unavailable')

    def test_schema(self):
        self.assertEqual(recover.snapshot(plan, lambda p: [commit])['error'], 'schema')

    def test_bad_revision(self):
        self.assertEqual(recover.snapshot(plan, lambda _: [dict(commit, sha='main')])['error'], 'unavailable')

    def test_throttle(self):
        def fail(_):
            raise HTTPError('', 429, '', {}, None)
        self.assertEqual(recover.snapshot(plan, fail)['error'], 'throttled')
