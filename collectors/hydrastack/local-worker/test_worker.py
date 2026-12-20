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
        self.assertEqual(worker.review(source)['status'],'review')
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
                             response(verdict='insufficient evidence',quote='NONE')]*3
            with patch.object(worker,'ROOT',path):
                worker.pilot()
            with ZipFile(path/'Atlas-6-pilot.zip') as z:
                rows=json.loads(z.read('review.json'))
            self.assertEqual(len(rows),3)
            self.assertEqual(req.call_count,9)
            self.assertTrue(all(len(x['result']['drafts'])==3 for x in rows))
