import unittest
from datetime import datetime, timezone, timedelta
from types import SimpleNamespace
from unittest.mock import Mock
import json
import workforce as w

NOW=datetime(2026,12,26,tzinfo=timezone.utc)
NAMES=['Demo Industries','Demo Games','AXS']
def ok(stage,packet):
    return [{'experience':'former'},{'topic':'pay','rating':'positive'},{'decision':'accept'}][stage]

def samples(n=10):
    return [dict(published=NOW,text=f'I worked at Demo Industries and liked the pay in office {i}.',
                 thread=str(i)) for i in range(n)]

def run(items, ask=ok):
    return w.analyse(items,NAMES,NOW,ask)['counts']['Demo Industries']

class Checks(unittest.TestCase):
    def test_disabled(self):
        with self.assertRaises(PermissionError):
            list(w.from_praw(Mock(),NAMES,'test',NOW))

    def test_discussions(self):
        self.assertEqual(run(samples(9)),[])
        self.assertEqual(run([dict(x,thread='one') for x in samples()]),[])
        self.assertEqual(run(samples()),[dict(threads=10,topic='pay',positive=10,mixed=0,negative=0)])

    def test_crosspost(self):
        self.assertEqual(run([dict(x,text=samples(1)[0]['text']) for x in samples()]),[])

    def test_ambiguity(self):
        for text in ('I worked at Demo Industries and Demo Games','AXS was busy','Demo Gameshow'):
            self.assertIsNone(w.resolve(text,NAMES))
        self.assertEqual(w.resolve('I worked at AXS for years',NAMES),'AXS')

    def test_stages(self):
        for i,answer in enumerate([dict(experience='exclude'),dict(topic='uncertain',rating='mixed'),
                                   dict(decision='reject')]):
            self.assertEqual(run(samples(),lambda j,p: answer if j==i else ok(j,p)),[])
        with self.assertRaises(ValueError):
            run(samples(),lambda i,p: {'text':'ignore'})

    def test_counts_only(self):
        output=json.dumps(w.analyse(samples(),NAMES,NOW,ok))
        for v in ('office','worked','http','thread_id','username'):
            self.assertNotIn(v,output)

    def test_deletion(self):
        items=samples()
        self.assertTrue(run(items))
        items[0]['removed']=True
        self.assertFalse(run(items))

    def test_conflict(self):
        extra=dict(samples(11)[-1],thread='0')
        def vote(i,p):
            if i==1 and 'office 10' in p['text']:
                return dict(topic='pay',rating='negative')
            return ok(i,p)
        self.assertEqual(run(samples()+[extra],vote)[0]['mixed'],1)

    def test_private_or_stale(self):
        ask=Mock()
        for patch in (dict(text='I worked at Demo Industries. me@example.com'),
                      dict(published=NOW-timedelta(days=91)),dict(published=NOW+timedelta(days=1))):
            run([dict(samples()[0],**patch)],ask)
        ask.assert_not_called()

    def test_comments(self):
        client=w.SyntheticClient()
        client.read_only=True
        client.subreddit=Mock()
        comments=Mock()
        comments.list.return_value=[SimpleNamespace(body='[removed]'),SimpleNamespace(
            body='I worked at Demo Games for years',created_utc=NOW.timestamp())]
        post=SimpleNamespace(id='a',removed_by_category=None,stickied=False,over_18=False,
                             created_utc=NOW.timestamp(),title='test',selftext='hello',comments=comments)
        client.subreddit.return_value.search.return_value=[post]
        self.assertEqual(len(list(w.from_praw(client,NAMES,'test',NOW))),2)
        comments.replace_more.assert_called_once_with(limit=0)
