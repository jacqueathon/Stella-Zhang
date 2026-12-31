import contextlib
import io
import unittest
import tempfile
import save
from unittest.mock import patch
from discover import *


class Checks(unittest.TestCase):
    def test_added_feeds_stay_on_approved_routes(self):
        sql=(ROOT/'install.sql').read_text().split('insert into atlas12.routes values',1)[1].split(';',1)[0]
        approved=set(re.findall(r"\('([^']+)','([^']+)','([^']+)'\)",sql))
        requested={(name,k,urlsplit(u).hostname) for name,pairs in ROUTES.items() for k,u in pairs}
        self.assertEqual(requested,approved)
        self.assertEqual(len(ROUTES['*']),len(set(u for _,u in ROUTES['*'])))
        self.assertGreaterEqual(len(ROUTES['*']),13)
        self.assertLessEqual(sum(map(len,ROUTES.values())),80)

    def test_nonfeeds_are_not_usable_coverage(self):
        u='https://example.com/feed'
        for data in ('<html><title>Verify</title></html>','<rss/>'):
            with self.assertRaisesRegex(ValueError,'unavailable'):
                list(records(u,data,'industry'))

    def test_alternate_feeds_deduplicate_and_keep_publication_date(self):
        xml=('<feed xmlns="http://www.w3.org/2005/Atom"><entry>'
             '<title>Experian launches new service</title><published>2024-11-11T22:00:00Z</published>'
             '<link href="https://www.globenewswire.com/story"/>'
             '<link rel="self" href="https://www.globenewswire.com/metadata"/></entry></feed>')
        def public(_,site):
            if urlsplit(site).hostname=='www.globenewswire.com':
                return site,xml
            raise ValueError('restricted')
        with patch.dict(os.environ,{},clear=True),patch.object(Reader,'page',public):
            payload=run()
        self.assertEqual(len(payload['rows']),1)
        self.assertEqual(payload['rows'][0],dict(title='Experian launches new service',employer='Experian',
                         url='https://www.globenewswire.com/story',day='2024-11-11',kind='industry'))
        self.assertTrue(any(x['state']=='restricted' for x in payload['checks']))

    def test_coverage_floor_and_partial_summary(self):
        checks=[dict(state='no_match',host='site')]*17+[dict(state='paused',host='other')]
        result=dict(checked=95,new_records=0,employers_with_additions=0)
        with tempfile.TemporaryDirectory() as d:
            path=Path(d)/'summary'
            with contextlib.redirect_stdout(io.StringIO()), patch.dict(os.environ,{'GITHUB_STEP_SUMMARY':str(path)}):
                with self.assertRaises(SystemExit):
                    save.report(checks,result)
                save.report(checks+[dict(state='matched',host='site2')],result)
            self.assertIn('partial. Read 18 of 19 routes across 2 accessible hosts',path.read_text())

    def test_panel(self):
        self.assertEqual(len(PANEL),95)
        self.assertEqual(len(set(ROUTES)-{'*'}),18)
        self.assertFalse((set(ROUTES)-{'*'})-set(PANEL))
        for pairs in ROUTES.values():
            for k,u in pairs:
                self.assertTrue(clean(u,u))
                self.assertIn(k,KINDS)

    def test_wire(self):
        u='https://www.prnewswire.com/news/demo/'
        h='<a class="newsreleaseconsolidatelink" href="/news-releases/demo"><h3><small>Oct 16, 2024, 10:00 ET</small>Company announces new initiative</h3></a>'
        self.assertEqual(review('Demo','wire',u,u,h)[0]['day'],'2024-10-16')
        self.assertFalse(review('Demo','wire',u,u,h.replace('2024','2018')))
        self.assertFalse(review('Demo','wire',u,u,h.replace('2024','2099')))

    def test_ir(self):
        u='https://example.com/news'
        h='<div class="lfg-details"><div class="nir-widget--news--headline"><a href="/a">Public release</a></div><div class="nir-widget--news--date-time">July 19, 2024</div></div>'
        self.assertEqual(review('Demo','ir',u,u,h)[0]['day'],'2024-07-19')

    def test_rss(self):
        u='https://example.com/rss'
        r='<rss><item><link>https://example.com/a</link><title>SingerLewak partnership</title><pubDate>Wed, 11 Nov 2026 12:00:00 GMT</pubDate></item></rss>'
        self.assertEqual(review('*','industry',u,u,r)[0]['employer'],'SingerLewak')
        self.assertFalse(review('*','industry',u,u,r.replace('com/a','net/a')))
        with self.assertRaises(Exception):
            review('*','industry',u,u,'<!DOCTYPE example>'+r)

    def test_ambiguity(self):
        self.assertFalse(matches('Vast','Vast resources'))
        self.assertFalse(matches('Experian','ExperianX'))

    def test_qualified_short_names(self):
        self.assertFalse(matches('Plug','Plug Power opens a new factory'))
        self.assertTrue(matches('Plug','Plug Motors starts electric vehicle auction'))
        for n in PANEL:
            self.assertTrue(matches(n,n+' '+urlsplit(PANEL[n]).hostname))

    def test_event(self):
        u='https://example.com/event'
        self.assertIsNone(review('Twitch','event',u,u,'<title>Public event</title><time datetime="2024-04-03"></time>')[0]['day'])

    def test_missing_date(self):
        self.assertIsNone(parse_day('2026-02-30'))
        self.assertIsNone(parse_day('yesterday'))

    def test_robots(self):
        with self.assertRaises(ValueError):
            list(records('https://example.com','<meta name="robots" content="noindex">','press'))

    def test_isolation(self):
        with patch.object(Reader,'page',side_effect=[ValueError('restricted'),('https://example.com/','<title>News announcement</title>')]):
            r,s=visit([('A','partner','https://example.com/'),('B','partner','https://example.com/')])
            self.assertEqual([x['state'] for x in s],['restricted','matched'])

    def test_no_secret(self):
        with patch.dict(os.environ,{'SUPABASE_SECRET_KEY':'dummy'}):
            with self.assertRaises(RuntimeError):
                run()
