import unittest
from datetime import date
from notes import prepare,insert
from report import render


class Checks(unittest.TestCase):
    def setUp(self):
        self.row=dict(employer='Test',site='reddit',url='https://www.reddit.com/r/demo/comments/test',
                      published=None,summary='A fictional example.',access='Indexed extract',
                      batch='Added',topic='management')
        self.data=dict(names=['Test']+[str(i) for i in range(94)],rows=[self.row])

    def test_filter(self):
        for topic in ('identity','customer','hearsay','hiring','unavailable','duplicate','contractor'):
            self.row['topic']=topic
            self.assertIsNone(prepare(self.data,date.today())[0]['question'])

    def test_escape(self):
        self.row['summary']='<img onerror="test">'
        rows=prepare(self.data,date.today())
        self.assertIsNotNone(rows[0]['question'])
        self.assertNotIn('<img',render(self.data['names'],rows))
        self.assertNotIn(self.row['summary'],insert(rows))

    def test_validation(self):
        for k,v in [('employer','Unknown'),('url','https://www.reddit.com.fake.com/'),
                    ('published','Dec 31, 2099')]:
            with self.assertRaises(ValueError):
                prepare(dict(self.data,rows=[dict(self.row,**{k:v})]),date.today())
        with self.assertRaises(ValueError):
            prepare(dict(self.data,rows=[self.row,self.row]),date.today())
