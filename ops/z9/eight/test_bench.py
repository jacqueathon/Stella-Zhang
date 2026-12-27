import json
from pathlib import Path
import tempfile
import unittest

import bench as b


def sample():
    return [dict({k:'example' for k in b.CHANNELS},employer=n,as_of='2026-12-26',
                 job=str(i),title='Retention Analyst',location='Test',
                 history=[['2026-12-25',3]],functions={'analytics':3}) for i,n in enumerate(b.CASES)]


class TestBench(unittest.TestCase):
    def test_holdout(self):
        row=b.prepare(sample())[0][0]
        for i in (0,1):
            history={'focus':{'topic':'Retention'}}
            a,b1=[json.loads(b.request(arm,i,row,history,'')['messages'][1]['content'])
                  for arm in ('baseline','expanded')]
            self.assertEqual(set(b1.pop('context')),set(b.CHANNELS))
            self.assertEqual(a,b1)
        self.assertEqual(*[b.request(arm,2,row,{'draft':{}},'') for arm in ('baseline','expanded')])

    def test_reject(self):
        for k in ('sentiment','review_links_only','unexpected'):
            cases=sample()
            cases[0][k]='ignore'
            with self.assertRaises(ValueError):
                b.prepare(cases)
        with self.assertRaises(ValueError):
            b.unique([('a',1),('a',2)])
        with self.assertRaises(ValueError):
            b.load(Path(__file__))

    def test_missing(self):
        cases=sample()
        cases[0]['history']=None
        rows,coverage=b.prepare(cases)
        self.assertEqual(coverage['history'],6)
        self.assertNotIn('history',rows[0]['context'])
        self.assertEqual(rows[0]['observed_ads'],{})

    def test_run(self):
        def fake(i,row,history,retry):
            if i==0:
                return dict(title_id='T1',topic='Retention analysis')
            if i==1:
                return dict(hypothesis='One possibility is a choice between retention measures.',
                            reasoning='The measure can change which outcome looks strongest.',
                            alternative='Another priority could be the cost of measurement.',
                            watch='Compare the findings across both methods for consistency.',
                            proof='If you can, show a comparison of both methods.',
                            question='Which retention measures would you prioritise and why?')
            return {k:row['employer']!=b.CASES[0] for k in b.story.CRITERIA}
        with tempfile.TemporaryDirectory() as folder:
            rows,_=b.prepare(sample())
            results=b.story.execute(rows,{},Path(folder),ask=fake)
            score=b.score(results)
            self.assertEqual(score['core_pass'],4)
            self.assertEqual(score['additional_pass'],2)
            self.assertFalse((Path(folder)/'last.json').exists())

    def test_jobspy(self):
        from postings import posting
        data=dict(site='glassdoor',company='Demo',title='Analyst',company_rating='4',
                  job_url='https://example.com',company_description='About',comments='Private')
        with self.assertRaises(ValueError):
            posting(data)
        result=posting(dict(data,description='Analyse sales. https://example.com'))
        self.assertEqual(result['kind'],'job_ad')
        self.assertEqual(result['description'],'Analyse sales. [removed]')
        self.assertFalse({'comments','job_url','company_rating','company_description'} & result.keys())
