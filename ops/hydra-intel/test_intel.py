from contextlib import redirect_stdout
from io import StringIO
import json
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError
from tempfile import TemporaryDirectory
import os

import collect
import publish


class Intel(unittest.TestCase):
    def setUp(self):
        # Simulated failures must not emit GitHub annotations from offline tests.
        self.output = self.enterContext(redirect_stdout(StringIO()))
        self.row = dict(start='2025-01-01', end='2025-03-31', filed='2025-05-01',
                        form='10-Q', accn='0001234567-25-000001', val=12)

    def parse(self, *rows):
        tags = {'Revenues': {'units': {'USD': rows}}}
        return collect.quarters({'cik': 123, 'facts': {'us-gaap': tags}}, 123)

    def test_revisions(self):
        revised = dict(self.row, val=13, filed='2025-05-03', form='10-Q/A')
        self.assertEqual(self.parse(revised, self.row)[0]['metrics']['revenue']['usd'], 13)

    def test_reject_cumulative_and_invalid(self):
        for change in [dict(end='2025-06-30', filed='2025-08-01'),
                       dict(end='2025-12-31', filed='2026-02-01', form='10-K'),
                       dict(val=float('nan')), dict(accn='bad'), dict(form='8-K')]:
            self.assertEqual(self.parse(dict(self.row, **change)), [])

    def test_gaps_and_limit(self):
        rows = [dict(self.row, start=f'{y}-01-01', end=f'{y}-03-31') for y in range(2016,2025)]
        result = self.parse(*rows)
        self.assertEqual(len(result), 6)
        self.assertEqual(result[0]['end'], '2024-03-31')

    def test_wrong_issuer(self):
        with self.assertRaises(ValueError):
            collect.quarters({'cik': 1}, 2)

    def test_wrong_project(self):
        with patch.dict(os.environ, SUPABASE_URL='https://other.invalid'):
            with self.assertRaises(ValueError):
                publish.publish()

    @patch.dict(os.environ, SEC_CONTACT='test@example.com')
    @patch('collect.time.sleep')
    @patch('collect.urllib.request.build_opener')
    def test_rate_limit(self, opener, sleep):
        opener.return_value.open.side_effect = HTTPError('',429,'',{},None)
        with TemporaryDirectory() as tmp:
            cwd = os.getcwd()
            try:
                os.chdir(tmp)
                collect.collect()
                data = json.loads(Path('packet.json').read_text())
            finally:
                os.chdir(cwd)
        self.assertEqual(opener.return_value.open.call_count, 1)
        self.assertEqual(len(data), 14)
        self.assertEqual(sum(x['status']=='deferred' for x in data.values()), 13)

    def simulate(self, errors, issuers=None):
        from io import BytesIO
        from contextlib import chdir
        issuers = issuers or {'Example': 123}
        raw = json.dumps({'cik': 123, 'facts': {'us-gaap': {
            'Revenues': {'units': {'USD': [self.row]}}}}}).encode()
        with TemporaryDirectory() as tmp, chdir(tmp), patch.dict(os.environ, SEC_CONTACT='test@example.com'), \
                patch('collect.time.sleep') as sleep, patch.object(collect, 'ISSUERS', issuers), \
                patch('collect.urllib.request.build_opener') as opener:
            opener.return_value.open.side_effect = errors + [BytesIO(raw)]
            collect.collect()
            return json.loads(Path('packet.json').read_text()), [c.args[0] for c in sleep.call_args_list]

    def test_transient_retry_with_delay(self):
        for failure, pause in [(HTTPError('',503,'',{'Retry-After':'9'},None),9),
                               (TimeoutError(),4), (HTTPError('',502,'',{},None),4)]:
            packet, sleeps = self.simulate([failure])
            self.assertEqual(sleeps, [1.1, pause])
            self.assertEqual(packet['Example']['status'], 'ok')

    def test_retry_after_date(self):
        with patch('collect.time.time', return_value=0.5):
            self.assertEqual(collect.retry_after('Thu, 01 Jan 1970 00:00:09 GMT'),9)
            self.assertIsNone(collect.retry_after('invalid'))

    def test_origin_stop(self):
        for code, hint in [(403,'1'), (429,'5'), (503,'40'), (503,'invalid')]:
            packet, sleeps = self.simulate([HTTPError('',code,'',{'Retry-After':hint},None)],
                                           {'First':123,'Second':124})
            self.assertEqual(sleeps, [1.1])
            self.assertEqual(packet['First']['status'], 'error' if code==503 else 'blocked')
            self.assertEqual(packet['Second']['status'], 'deferred')

    def test_no_retry_on_nontransient_or_stale_issuer(self):
        packet, sleeps = self.simulate([HTTPError('',404,'',{},None)])
        self.assertEqual(packet['Example']['status'], 'absent')
        self.assertEqual(sleeps, [1.1])
        packet, sleeps = self.simulate([], {'Other':456})
        self.assertEqual(packet['Other']['status'], 'error')
        self.assertEqual(sleeps, [1.1])

    def test_global_retry_limit(self):
        packet, sleeps = self.simulate([TimeoutError() for _ in range(8)], {str(i):i for i in range(5)})
        self.assertEqual(sleeps.count(4), 3)
        self.assertTrue(all(i['status']=='error' for i in packet.values()))

    def test_fallback_ledger(self):
        from datetime import date
        import sys
        with patch.object(sys, 'path', [str(Path(__file__).resolve().parents[1]/'hydra-financial'), *sys.path]):
            import engine
        record = {'name':'Roku','start':'2026-07-01','end':'2026-09-30','revenue':123,
                  'url':'https://www.sec.gov/Archives/edgar/data/1428439/example.htm',
                  'filed':'2026-11-02','tag':'Total net revenue'}
        packet = {'Roku':dict(cik=1428439,status='blocked')}
        def run(records, today=date(2026,12,30), cache=None):
            with patch.object(engine, 'STATEMENTS', records):
                return list(publish.fallback_rows(packet, cache or [], engine, today))

        self.assertIn('USD 123',run([record])[0])
        self.assertEqual(run([record],date(2027,3,4)),[])
        self.assertEqual(run([record, dict(record, revenue=124)]),[])
        for invalid in (dict(url='https://unknown.example'), dict(filed='2027-02-03'),
                        dict(name='Other'),dict(start='2026-01-01')):
            self.assertEqual(run([dict(record, **invalid)]),[])
        cached = dict(name='Roku', website='https://www.roku.com',cik=1428439,cache=[],quarters=[
            dict(start='2026-07-01',end='2026-09-30', metrics={'revenue':dict(
                accession='0001234567-26-000001',tag='Revenues',filed='2026-11-03',usd=124)})])
        self.assertIn('USD 124',run([],cache=[cached])[0])
        self.assertEqual(run([],cache=[dict(cached,cik=1)]),[])
        self.assertEqual(run([record],cache=[cached]),[])
        packet['Roku']['status']='ok'
        self.assertEqual(run([record]),[])

    def test_publish_preserves_original_outage_and_fallback_is_read_only(self):
        from contextlib import chdir
        from io import BytesIO
        from unittest.mock import MagicMock
        summary = dict(employers=1,openings=17,with_events=0,with_financials=1,with_baseline=0)
        primary, read = MagicMock(), MagicMock()
        primary.getresponse.return_value = BytesIO(json.dumps(summary).encode())
        primary.getresponse.return_value.status = 200
        read.getresponse.return_value.status = 503
        original = {'Roku':dict(status='blocked',cik=1428439)}
        with patch.dict(os.environ,SUPABASE_URL='https://'+publish.HOST,SUPABASE_SECRET_KEY='fake'), \
                TemporaryDirectory() as tmp, chdir(tmp), \
                patch('http.client.HTTPSConnection',side_effect=[primary,read]) as connect:
            Path('packet.json').write_text(json.dumps(original))
            publish.publish()
            self.assertEqual(json.loads(primary.request.call_args.args[2]),{'packet':original})
            self.assertEqual(read.request.call_args.args[1], '/rest/v1/rpc/hydra_financial_input_v22')
            self.assertEqual(json.loads(read.request.call_args.args[2]), {})
            self.assertEqual(connect.call_count,2)
            self.assertIn('Financial cache unavailable', self.output.getvalue())
            self.assertEqual(json.loads(Path('packet.json').read_text()), original)
