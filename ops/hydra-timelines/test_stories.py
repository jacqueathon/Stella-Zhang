import unittest
from unittest.mock import patch
from stories import build,story,fingerprint
import reader23
import worker

DAY='2026-12-29'


def fixture():
    e=dict(source='fact',date='2026-12-01',text='Announced a new facility.',
           url='https://example.org/updates',direction='positive')
    return dict(employer='Test',id='t',events=[e],review_count=0,flagged=0,pilot_draft=None,
                hiring_at=DAY,assembled=DAY,financial_at=DAY,openings=4,
                departments={'engineering':{'active':4}},report=dict(name='Test',scope='unverified'))


class StoryTests(unittest.TestCase):
    def test_missing(self):
        x=fixture()
        x['events']=[]
        r=story(x,DAY)
        self.assertFalse(r['timeline'])
        self.assertFalse(r['hypothesis'])
        self.assertIn('4 active adverts',r['summary'])

    def test_keep_adverse_first_in_copy_and_sort_timeline(self):
        x=fixture()
        x['events'].append(dict(x['events'][0],date='2026-11-20',
                           text='Reported plans to reduce staff.',direction='adverse'))
        r=story(x,DAY)
        self.assertIn('reduce staff',r['summary'])
        self.assertEqual(r['timeline'][0]['date'],'2026-12-01')
        self.assertIsNone(r['hypothesis'])

    def test_dedup_and_review(self):
        x=fixture()
        e=x['events'][0]
        x['events']+=[dict(e,url=e['url']+'?hsLang=en'),dict(e,source='news',text='Unverified'),
                       dict(e,date='2027-03-01'),dict(e,date='2020-01-01')]
        self.assertEqual(len(story(x,DAY)['timeline']),1)

    def test_hypothesis_expires(self):
        x=fixture()
        key=fingerprint(x['events'][0])[:16]
        with patch.dict('stories.ANGLES',{'Test':(key,'engineering','Possibly A.','Possibly B.','Possible work.','How?')}):
            self.assertTrue(story(x,DAY)['alternative'])
            self.assertFalse(story(x,'2027-09-01')['hypothesis'])
            self.assertFalse(story(dict(x,flagged=1),DAY)['hypothesis'])
            x['events'][0]['text']='Updated.'
            self.assertFalse(story(x,DAY)['hypothesis'])

    def test_mismatch(self):
        x=fixture()
        for rows in ([x,x],[],[dict(x,openings=2)],[dict(x,employer='Not Test')]):
            with self.assertRaises(ValueError):
                build(rows,DAY)

    def test_safe_reader(self):
        x=fixture()
        x['events'][0]['text']='<script>unsafe()</script>'
        self.assertNotIn('<script>unsafe()',reader23.render([story(x,DAY)]))
        x['events'][0]['url']='javascript:alert(1)'
        with self.assertRaises(ValueError):
            story(x,DAY)

    def test_preview_does_not_save(self):
        with patch.object(worker,'rpc',return_value=[fixture()]) as call,patch('sys.argv',['worker.py']):
            worker.main()
        call.assert_called_once_with('input',{})

    def test_wrong_project(self):
        with patch.dict('os.environ',SUPABASE_URL='https://example.org'):
            with self.assertRaises(ValueError):
                worker.rpc('save',{})
