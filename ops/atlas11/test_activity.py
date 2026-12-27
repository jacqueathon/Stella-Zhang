import unittest
from unittest.mock import patch
from collect import PANEL,Reader,inspect,clean,feed,scan
from sources import match

SITE='https://www.example.com'

class Checks(unittest.TestCase):
    def test_registry(self):
        self.assertEqual(len(PANEL),95)
        self.assertTrue(all(clean(v,v) for v in PANEL.values()))

    def test_urls(self):
        for url in ('http://example.com/a','https://example.com.evil.org/news','https://127.0.0.1',
                    'https://example.com/a?token=key','https://user@example.com/login','https://example.com/logout'):
            self.assertIsNone(clean(url,SITE))

    def test_robots(self):
        r=Reader(SITE)
        with patch.object(r,'raw',return_value=(200,'User-agent: *\nDisallow: /')) as call:
            with self.assertRaisesRegex(ValueError,'restricted'):
                r.page(SITE)
            self.assertEqual(call.call_count,1)

    def test_redirect(self):
        r=Reader(SITE)
        with patch.object(r,'raw',side_effect=[(404,''),(302,'https://example.net/a')]) as call:
            with self.assertRaisesRegex(ValueError,'offsite'):
                r.page(SITE)
            self.assertEqual(call.call_count,2)

    def test_exclusion(self):
        with self.assertRaisesRegex(ValueError,'excluded'):
            inspect(SITE,'<meta name="robots" content="noarchive">',SITE)

    def test_links(self):
        h,f,l,s=inspect(SITE,'<a href="/events">Events</a><a href="/news/innovation-award">Innovation award</a>'
            '<a href="https://www.linkedin.com/posts/example_award-activity-2026">Post</a>'
            '<a href="https://www.linkedin.com/in/person">Person</a>',SITE)
        self.assertEqual(h,[SITE+'/events'])
        self.assertEqual(l[SITE+'/news/innovation-award'][0],'award')
        self.assertEqual(len(s),1)

    def test_feed(self):
        rss='<rss><item><link>/news/demo</link><title>Industry award won</title></item></rss>'
        self.assertIn(SITE+'/news/demo',feed(rss,SITE))
        with self.assertRaises(Exception):
            feed('<!DOCTYPE foo>'+rss,SITE)

    def test_names(self):
        self.assertIn('Anduril Industries',list(match('Anduril Industries at an event')))
        self.assertNotIn('Vast',list(match('Vast potential')))

    def test_isolation(self):
        with patch.object(Reader,'page',side_effect=ValueError('restricted')):
            self.assertEqual(scan('test',SITE)['state'],'restricted')


    def test_old_sitemap(self):
        from collect import archive
        doc='<urlset><url><loc>https://example.com/events/2024/conference-with-awards</loc></url></urlset>'
        self.assertEqual(len(archive(doc,SITE)),1)
        self.assertFalse(archive(doc.replace('example.com','other.com'),SITE))

    def test_money_recognition_is_not_award(self):
        from collect import classify
        self.assertEqual(classify('Revenue Recognition/ASC 606'),'news')

    def test_atom(self):
        atom='<feed><entry><title>New product release</title><link href="/news/new-product-release"/></entry></feed>'
        self.assertEqual(len(feed(atom,SITE)),1)
