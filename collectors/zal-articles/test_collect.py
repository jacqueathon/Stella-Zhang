import unittest
from unittest.mock import patch
from collect import *

class Tests(unittest.TestCase):
    def setUp(self):
        self.site='https://example.com/'
        self.html='<h1>New facilities in California</h1><time datetime="2025-05-02"></time><article>'+''.join(f'<p>{n} '+('words '*90)+'</p>' for n in range(3))+'</article>'

    def test_offsite(self):
        for u in ['http://example.com/news','https://example.com@other.com','https://other.example.com','https://example.com:443/']:
            self.assertIsNone(clean(u,self.site))

    def test_robots(self):
        with patch.object(Reader,'raw',return_value=(200,'User-agent: *\nDisallow: /')) as req:
            with self.assertRaises(ValueError): Reader(self.site).page(self.site)
            req.assert_called_once()

    def test_body(self):
        row=extract('X',self.site,BeautifulSoup(self.html,'html.parser'))
        self.assertIn('2 words',row['body'])
        self.assertEqual(row['published'],'2025-05-02')
        self.assertEqual(hashlib.sha256(row['body'].encode()).hexdigest(),row['sha'])

    def test_rejected(self):
        for html in [self.html.replace('2025','2099'),self.html.replace('words',''),self.html+'<article></article>',self.html.replace('words','subscribe to read')]:
            with self.assertRaises(ValueError): extract('X',self.site,BeautifulSoup(html,'html.parser'))

    def test_links(self):
        page=BeautifulSoup('<a href="/news">All</a><a href="/news/a-long-title-for-a-new-office?tracking=x">story</a>','html.parser')
        hubs,items=links((self.site,page),self.site)
        self.assertEqual(len(hubs),1)
        self.assertEqual(items,['https://example.com/news/a-long-title-for-a-new-office'])
