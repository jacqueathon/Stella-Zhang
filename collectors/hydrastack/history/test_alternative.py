import unittest
from alternative import prepare, KAG, DATA

targets = {'Example':['example']}
item = dict(company_name='Example',job_title='Data Scientist',job_location='Irvine, CA',
            job_posted_date='2023-05-01',job_work_from_home=False,job_country='United States')
post = dict(company_name='Example',title='Data Scientist',job_id='1234567',location='Irvine, CA',
            remote_allowed='',job_posting_url='https://www.linkedin.com/jobs/view/1234567/?trk=test',
            original_listed_time='1713397508000.0')


class Archive(unittest.TestCase):
    def test_observations(self):
        self.assertEqual(len(prepare(DATA,[item,item,dict(item,job_title='Analyst'),
            dict(item,job_work_from_home=True),dict(item,job_posted_date='2022-01-02')],targets)),2)

    def test_ids(self):
        result = prepare(KAG,[post,post,dict(post,job_id='1234568'),
                              dict(post,original_listed_time=''),dict(post,company_name='Example two')],targets)
        self.assertEqual(result,[dict(company='Example',place='Irvine, CA',day='2024-04-17',identity='1234567')])

    def test_ambiguous(self):
        with self.assertRaises(ValueError):
            prepare(DATA,[item],dict(targets,other=['example']))

    def test_remote(self):
        self.assertFalse(prepare(KAG,[dict(post,remote_allowed='1.0')],targets))
