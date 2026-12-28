import unittest
from datetime import date
from brief import brief, channels, index, groups

class TestBrief(unittest.TestCase):
    def setUp(self):
        self.row=dict(company_id='abc', employer='Example', as_of='2026-12-28',
            total='5', departments={'engineering':{'ads':3}}, first_seen_7d=1,
            returned_90d=0,possible_reposts_90d=0,metrics=[],questions=[],
            events=[dict(source='https://example.org',scope='US',day='2026-12-01',
                         channel='announcements',fact='Subscription renewals improved')])
        self.job=dict(employer='Example',title='Engineer',description='Support subscription renewals')
        self.roster=index([self.row],date(2026,12,28))
    def read(self):
        return brief(self.roster,self.job)
    def test_relevance(self):
        self.assertEqual(len(self.read()['developments']),1)
        self.job['description']='Maintain equipment'
        self.assertFalse(self.read()['developments'])
    def test_wrong_company(self):
        self.job['company_id']='other'
        self.assertIsNone(self.read())
    def test_age(self):
        for day in ['2026-12-29','2024-12-01']:
            self.row['events'][0]['day']=day
            self.assertFalse(self.read()['developments'])
    def test_duplicate(self):
        with self.assertRaises(ValueError):
            index([self.row]*2,date(2026,12,28))
    def test_stale(self):
        with self.assertRaises(ValueError):
            index([self.row],date(2027,1,1))
    def test_history(self):
        self.assertEqual(self.read()['same_function_ads'],{'ads':3})
        self.assertEqual(groups('Product Marketing Intern'),'marketing')
        self.job['title']='Fellow'
        self.assertIsNone(self.read()['same_function_ads'])
    def test_workforce(self):
        self.row['questions']=[dict(topic='hours',question='Typical hours?',summary='raw-review-canary')]
        self.assertNotIn('raw-review-canary',str(self.read()))
        self.assertEqual(self.read()['workplace_questions'],['Typical hours?'])
    def test_metrics(self):
        self.row['metrics']=[dict(metric=m,q='2026-07-01',amount=100) for m in ('contracts','revenue')]
        self.assertTrue(channels(self.row)['government'])
        self.assertTrue(channels(self.row)['financials'])
        self.assertEqual(len(self.read()['developments']),1)
        self.job['description']='Manage government contracts'
        self.assertEqual(self.read()['developments'][0]['metric'],'contracts')
