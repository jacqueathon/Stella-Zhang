from contextlib import redirect_stdout
import io
import json
import os
from unittest.mock import patch
import unittest

import editorial
import reader
import worker


def fixture():
    return [dict(id=str(i), employer=name, revision='r', snapshot='2026-12-29T00:10:00+00:00',
                 openings=4, departments={'engineering':{'active':4}}, candidates=[],
                 sec_status='unmapped', financial_period=None)
            for i,name in enumerate(list(editorial.PILOT)+['Other company'])]


def example():
    return dict(source='fact', text='Company announced an expansion.',
                date='2026-11-10',url='https://example.org/announcement')


class EditorialTests(unittest.TestCase):
    def test_pilot_only(self):
        packets, drafts = editorial.assemble(fixture())
        self.assertEqual(len(drafts),10)
        self.assertNotIn('draft',packets['10'])
        self.assertTrue(all(d['state']=='private_draft' and not d['hypothesis'] for d in drafts))
        self.assertTrue(all(not editorial.BANNED.search(d['summary']) for d in drafts))

    def test_hypotheses_require_exact_fresh_sources(self):
        row = fixture()[0]
        fact = example()
        name = row['employer']
        copy = (editorial.fingerprint(fact),*editorial.PILOT[name][1:])
        with patch.dict(editorial.PILOT,{name:copy}):
            def generate(e,day='2026-12-29'):
                return editorial.brief(row,[e],day)
            self.assertTrue(generate(fact)['hypothesis'])
            self.assertTrue(generate(fact)['alternative'])
            self.assertFalse(generate(dict(fact,text='Different event'))['hypothesis'])
            self.assertFalse(generate(dict(fact,url='https://example.org/b'))['hypothesis'])
            self.assertFalse(generate(fact,'2027-11-01')['hypothesis'])

    def test_no_rating_or_advice(self):
        fact=example()
        with patch.dict(editorial.PILOT,{'True Anomaly':(editorial.fingerprint(fact),'engineering',
                         'You should apply now.',None,None,None,'Why?')}):
            with self.assertRaises(ValueError):
                editorial.brief(fixture()[0],[fact],'2026-12-29')

    def test_roster_and_count_guards(self):
        rows=fixture()
        for invalid in [rows[1:],rows+[rows[0]],[dict(rows[0],openings=5)]+rows[1:]]:
            with self.assertRaises(ValueError):
                editorial.assemble(invalid)

    def test_reader_escapes_and_withholds(self):
        rows=fixture()
        rows[0]['candidates']=[dict(example(),text='<script>danger()</script>'),
            dict(example(),source='news',text='Do not render me',url='https://news.example.org/')]
        page=reader.render(editorial.assemble(rows)[1])
        self.assertNotIn('<script>danger()',page)
        self.assertNotIn('Do not render me',page)
        self.assertNotIn('javascript:',reader._source('javascript:alert(1)'))
        self.assertEqual(page.count('<article id='),10)

    def test_wrong_destination(self):
        with patch.dict(os.environ,SUPABASE_URL='https://example.org'):
            with self.assertRaises(ValueError):
                worker.rpc('save',{})

    def test_main_preview_and_save(self):
        for args in ([],['--save']):
            replies=[fixture(),{'employers':11,'pilots':10}]
            with patch('sys.argv',['worker.py',*args]),patch.object(worker,'rpc',side_effect=replies) as rpc:
                out=io.StringIO()
                with redirect_stdout(out):
                    worker.main()
                self.assertEqual(rpc.call_count,1+len(args))
                self.assertNotIn('True Anomaly',out.getvalue())

    def test_rpc_contract(self):
        data=io.BytesIO(json.dumps(fixture()).encode())
        data.status=200
        with patch.dict(os.environ,SUPABASE_URL='https://'+worker.HOST,SUPABASE_SECRET_KEY='test'), \
                patch('worker.HTTPSConnection') as mock:
            mock.return_value.getresponse.return_value=data
            self.assertEqual(worker.rpc('input',{}),fixture())
            args=mock.return_value.request.call_args.args
            self.assertEqual(args[:2],('POST','/rest/v1/rpc/hydra_editorial_input_v21'))
            self.assertEqual(args[3]['apikey'],'test')
