import datetime as dt
import unittest
from unittest.mock import patch
import daily_history as h


class Discovery(unittest.TestCase):
    def setUp(self):
        self.state = {'companies': {'Anduril Industries': [], 'Rocket Lab': ['2024Q1']}, 'done': []}
        self.item = dict(company_name='Anduril', locations=['New York, NY','Tustin, CA'],
                         date_posted=1711929600, id='a'*36, title='Analyst', url='https://example.org/job')

    def test_weakest_first(self):
        self.state['companies'] = {'weak':['2024Q1'], 'strong':['2024Q2','2024Q3','2024Q4']}
        slots = h.plan(self.state, dt.date(2024,6,30))
        self.assertEqual(len(set(slots)), 4)
        self.assertEqual([s[1] for s in slots[:2]], ['2024-04-30','2024-05-31'])

    def test_limits(self):
        self.assertEqual(h.plan(self.state,dt.date(2024,1,4)), [])
        self.state['done'] = [[repo,'2024-01-31'] for repo in h.REPOS]
        self.assertEqual(h.plan(self.state,dt.date(2024,2,10)), [])
        for year in (2027, 2030):
            done = set()
            state = dict(self.state, done=done)
            while slots := h.plan(state, dt.date(year, 2, 10)):
                self.assertFalse(done.intersection(slots))
                done.update(slots)
            self.assertEqual(max(d for _, d in done), f'{year}-01-31')
        self.item['date_posted'] = 1800000000
        self.assertEqual(len(h.extract([self.item], self.state['companies'], '2027-01-31')), 1)

    def test_evidence(self):
        rows = [self.item] + [dict(self.item, **change) for change in [
            {'locations':['Orange, NJ']}, {'company_name':'Anduril subsidiary'},
            {'date_posted':1}, {'date_posted':1800000000}, {'url':'javascript:bad'}]]
        out = h.extract(rows,self.state['companies'],'2024-04-30')
        self.assertEqual([r['employer'] for r in out], ['Anduril Industries'])
        self.assertEqual(out[0]['reported_date'],'2024-04-01')
        with self.assertRaises(ValueError):
            h.extract([{}],self.state['companies'],'2024-04-30')

    def test_isolation(self):
        with patch.object(h,'rpc',side_effect=[self.state,1]) as rpc, patch.object(h,'plan',return_value=[
            ('a','2024-01-31'),('b','2024-01-31')]), patch.object(h,'snapshot',side_effect=[
                TimeoutError(),{'rows':[self.item]}]),patch('builtins.print'):
            self.assertEqual(h.run(True),1)
            self.assertEqual(rpc.call_args.args[0],'save_history_snapshot')

    def test_preview(self):
        with patch.object(h,'rpc',return_value=self.state) as rpc, patch.object(h,'plan',return_value=[
            ('a','2024-01-31')]),patch.object(h,'snapshot',return_value={'rows':[]}),patch('builtins.print'):
            self.assertEqual(h.run(),0)
            rpc.assert_called_once_with('history_discovery_plan',{})
