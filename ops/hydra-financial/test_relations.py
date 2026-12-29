import io
import unittest
from unittest.mock import patch
from urllib.error import HTTPError
import relations as r

ROOT='https://ir.example.org/'
URL=ROOT+'earnings/2026/q4'
CONFIG={'name':'Sample Inc','hosts':['ir.example.org','*.reports.example.org'],'url':ROOT}
INDEX=b'<title>Investors</title><a href="/earnings/2026/q4">Quarterly results</a>'
RELEASE=b'''<title>Q4 Results</title><p>March 4, 2026</p>
    <p>Fiscal Year 2026 Total Revenues of $250.0M</p>
    <p>Q4 Total Revenues of $75.3M, up 12% year over year</p>
    <p>Q4 Subscription Revenues of $65.1M</p>
    <p>We announce our fourth quarter and fiscal year ended January 31, 2026.</p>
    <p>Operating income for the three months ended January 31, 2026 was $12.5 million.</p>
    <p>Net loss for the quarter ended January 31, 2026 was $3 million.</p>
    <p>We anticipate the new office will open next year.</p>'''


class IRTests(unittest.TestCase):
    def collect(self,page=RELEASE,config=CONFIG,known=()):
        with patch('relations._fetch',side_effect=[INDEX,page]), patch('relations.time.sleep'):
            return r.collect(config,'2026-04-09',known)

    def test_usd_q4(self):
        res=self.collect()
        self.assertEqual(res['status'],'ok')
        self.assertEqual(len(res['documents']),1)
        doc=res['documents'][0]
        self.assertEqual(doc['url'],URL)
        self.assertTrue(doc['commentary'][0].startswith('We anticipate'))
        q,=res['quarters']
        self.assertEqual((q['start'],q['end']),('2025-11-01','2026-01-31'))
        m=q['metrics']
        self.assertEqual(m['revenue']['value'],75300000)
        self.assertEqual(m['operating_income']['value'],12500000)
        self.assertEqual(m['net_income']['value'],-3000000)
        self.assertEqual(m['revenue']['sources'][0]['filed'],'2026-03-04')

    def test_unclear_period_or_currency(self):
        for page in [RELEASE.replace(b'March 4, 2026',b''),
                     RELEASE.replace(b'March 4, 2026',b'May 4, 2026'),
                     RELEASE.replace(b'January 31',b'January 30'),
                     RELEASE.replace(b'$',b'C$'),
                     RELEASE+b'<p>Revenue for three months ended January 31, 2025 was $91 million.</p>']:
            self.assertEqual(self.collect(page)['quarters'],[])
        self.assertFalse(self.collect(config=dict(CONFIG,currency='EUR'))['quarters'])

    def test_exclude_mismatched_labels_forecasts_and_annual_totals(self):
        for text in [b'Q3 Total Revenues',b'Fiscal Year 2026 Total Revenues',b'Adjusted Q4 Total Revenues',
                     b'Outlook for Q4 revenues',b'Q4 segment revenues']:
            for q in self.collect(RELEASE.replace(b'Q4 Total Revenues',text))['quarters']:
                self.assertNotIn('revenue',q['metrics'])

    def test_conflicting_repeats(self):
        q,=self.collect(RELEASE+b'<p>Q4 Total Revenues of $9.0M</p>')['quarters']
        self.assertNotIn('revenue',q['metrics'])

    def test_safe_hosts(self):
        for url in ['https://ir.example.org:42/', 'http://ir.example.org/',
                    'https://user@ir.example.org/','https://ir.example.org.evil.com/',
                    'https://reports.example.org/','file:///etc/passwd','https://127.0.0.1/']:
            self.assertFalse(r._safe(url,CONFIG['hosts']))
        self.assertTrue(r._safe('https://cdn.reports.example.org/release.pdf',CONFIG['hosts']))
        self.assertIsNone(r._NoRedirect().redirect_request(None,None,None,None,None,None))

    def test_pdf_mock(self):
        with patch('relations._pdf',return_value='March 4, 2026\nQ4 results\nWe plan to open offices next spring.'):
            data=self.collect(b'%PDF-1.3')
        self.assertEqual(data['documents'][0]['date'],'2026-03-04')
        self.assertEqual(len(data['documents'][0]['commentary']),1)

    def test_block_and_skip(self):
        with patch('relations._fetch',side_effect=HTTPError(ROOT,429,'',{},io.BytesIO())) as mock:
            self.assertEqual(r.collect(CONFIG,'2026-04-09')['status'],'blocked')
            self.assertEqual(mock.call_count,1)
        self.assertEqual(self.collect(known=[URL])['status'],'no_new_documents')

    def test_cap_downloads(self):
        seeds=[ROOT+str(i) for i in range(12)]
        with patch('relations._fetch',side_effect=[INDEX]+[RELEASE]*6) as mock,patch('relations.time.sleep'):
            result=r.collect(dict(CONFIG,seeds=seeds),'2026-04-09')
        self.assertEqual(mock.call_count,7)
        self.assertEqual(len(result['documents']),6)

    def test_size_guard(self):
        with patch('relations.build_opener') as op:
            res=op.return_value.open.return_value.__enter__.return_value
            res.status=200
            res.getheader.return_value='8000001'
            with self.assertRaises(ValueError):
                r._fetch(URL,4)
            res.read.assert_not_called()

    def test_direct_release_after_empty_index(self):
        with patch('relations._fetch',side_effect=[b'<title>Investor centre</title>',RELEASE]),patch('relations.time.sleep'):
            result=r.collect(dict(CONFIG,seeds=[URL]),'2026-04-09')
        self.assertEqual([x['url'] for x in result['documents']],[URL])

    def test_block_also_stops_direct_release(self):
        with patch('relations._fetch',side_effect=HTTPError(ROOT,403,'',{},io.BytesIO())) as request:
            result=r.collect(dict(CONFIG,seeds=[URL]),'2026-04-09')
        self.assertEqual(request.call_count,1)
        self.assertEqual(result['status'],'blocked')
