import json
import unittest
from unittest.mock import patch
import worker

source = dict(title='Local expansion', employer='A', published='2026',ticket='lease-secret')
def response(**d):
    return dict(done=True,done_reason='stop',message=dict(content=json.dumps(d)))

class Tests(unittest.TestCase):
    @patch('worker.request')
    def test_roles(self, req):
        req.side_effect=[response(event='expansion',quote='expansion'),
                         response(region='unknown',function='unknown',timing='unknown',quote='NONE'),
                         response(verdict='insufficient evidence',quote='Local')]
        self.assertEqual(worker.review(source)['status'],'held')
        for i,c in enumerate(req.call_args_list):
            self.assertEqual(c.args[1]['model'],worker.MODELS[i])
            self.assertNotIn('lease-secret',str(c))
            self.assertEqual('drafts' in str(c),i==2)
    @patch('worker.request')
    def test_hold(self, req):
        for r in (response(event='hiring',quote='NONE'),response(event='hiring',quote='invented'),
                  dict(done=True,done_reason='length'),response(event='wrong',quote='Local')):
            req.return_value=r
            self.assertEqual(worker.review(source)['status'],'held')
        self.assertEqual(req.call_count,8)
    @patch('worker.rpc',side_effect=[source,True,None])
    @patch('worker.review',return_value={'status':'held','drafts':{}})
    def test_stop(self, review, rpc):
        worker.work(3)
        self.assertEqual(rpc.call_count,3)
        self.assertEqual(rpc.call_args_list[1].args[1]['ticket'],source['ticket'])

    @patch('worker.request')
    def test_pilot_output(self, req):
        import tempfile
        from pathlib import Path
        from zipfile import ZipFile
        with tempfile.TemporaryDirectory() as d:
            path=Path(d)
            items=json.loads((worker.ROOT/'pilot.json').read_text())
            (path/'pilot.json').write_text(json.dumps(items))
            req.side_effect=[response(event='unknown',quote='NONE'),
                             response(region='unknown',function='unknown',timing='unknown',quote='NONE'),
                             response(verdict='insufficient evidence',quote='NONE')]*len(items)
            with patch.object(worker,'ROOT',path):
                worker.pilot()
            with ZipFile(path/'Atlas-6-1-results.zip') as z:
                rows=json.loads(z.read('review.json'))
            self.assertEqual(len(rows),len(items))
            self.assertEqual(req.call_count,3*len(items))
            self.assertTrue(all(len(x['result']['drafts'])==3 for x in rows))

class EvidenceTests(unittest.TestCase):
    def classify(self, title, timing='unknown'):
        result = worker.screen(title,dict(event='hiring',quote=title),
                               dict(region='OC/LA',timing=timing,quote=title),
                               dict(verdict='check source'))
        self.assertFalse(result['forecast_eligible'])
        return result['route']

    def test_headquarter_is_not_factory(self):
        self.assertEqual(self.classify('Torrance manufacturer raises capital to build factories'),'hold')
        self.assertEqual(self.classify('Torrance manufacturer announces hiring'),'hold')

    def test_wrong_and_mixed_locations(self):
        for title in ('Hiring in Bastrop County','Hiring in Irvine and Texas',
                      'Hiring announced - Long Beach campus'):
            self.assertEqual(self.classify(title),'hold')

    def test_objective_is_not_recruitment(self):
        self.assertEqual(self.classify('Long Beach campus incentive to spur hiring'),'hold')

    def test_timing_and_positive(self):
        self.assertEqual(self.classify('Hiring in Irvine','Q2 2027'),'hold')
        self.assertEqual(self.classify('Hiring in Irvine in Q2 2027','Q2 2027'),
                         'verify original source')
