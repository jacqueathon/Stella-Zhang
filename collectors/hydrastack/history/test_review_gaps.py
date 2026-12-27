import unittest
from datetime import date
from review_gaps import check, quarter, KAG
from perm_context import parseday, legal

row = dict(company_name='Rivian',title='Data Analyst',location='Irvine, CA',
           company_id='5.0',job_id='9999999',job_posting_url='https://www.linkedin.com/jobs/view/9999999/',
           original_listed_time='1713397508000.0',listed_time='1713397808000.0',remote_allowed='',
           application_url='https://careers.rivian.com/jobs/1234')
fact = dict(source=KAG,employer='Rivian',identity_key='9999999',reported='2024-04-17',
            q='2024-04-01',place='Irvine, CA')


def assess(r=row,f=fact):
    return check(r,f,{'5':'Rivian'},{'rivian':'Rivian'},{'irvine'})


class Review(unittest.TestCase):
    def test_link(self):
        self.assertEqual(assess(),'linked')
        self.assertEqual(assess(dict(row,application_url='https://careers.rivian.com.example.org/job')),'indirect')

    def test_title(self):
        self.assertEqual(assess(dict(row,title='Analyst (Remote)')),'remote')
        self.assertEqual(assess(dict(row,title='Data Analyst ...')),'truncated')

    def test_broken(self):
        for field in ('company_id','company_name','location','job_id','job_posting_url'):
            self.assertEqual(assess(dict(row,**{field:'incorrect'})),'mismatch')

    def test_dates(self):
        self.assertEqual(assess(row,dict(fact,q='2024-01-01')),'mismatch')
        self.assertEqual(assess(dict(row,listed_time='1700000000000')),'mismatch')
        self.assertEqual(quarter(date(2023,12,31)),'2023-10-01')
        self.assertEqual(parseday('45032'),date(2023,4,16))
        self.assertIsNone(parseday(''))

    def test_employer(self):
        self.assertEqual(legal('Rivian, LLC'),'rivian')
        self.assertNotEqual(legal('Rivian Holdings, Inc.'),'rivian')

    def test_context_preserves_status(self):
        from compare_recruitment import compare
        base = dict(employer='Rivian',q=fact['q'],status='Hold')
        events = [('Rivian',fact['q'],'2024-04-17','irvine','agency')]*2
        match, = compare([base],[fact],events)
        self.assertEqual((match['context'],match['status'],match['channels']),('City match','Hold',['agency']))
        other, = compare([base],[dict(fact,place='Brea, CA')],events)
        self.assertEqual(other['context'],'Region only')
        with self.assertRaises(ValueError):
            list(compare([], [fact], events))
