from unittest import TestCase
from reader24 import render


def example(name='Example Co', pilot=False):
    return dict(employer=name, pilot=pilot, as_of='2025-07-02', hiring_at='2025-07-01 21:30:00+00',
                fresh=True, revenue_series=[], timeline=[], openings=1,
                departments={'engineering':1}, hypothesis=None, alternative=None,
                summary='Obsolete summary', financial={'notes':['Keep this caveat.']},
                updates=[dict(date='2025-06-15', fact='Opened a second branch.', kind='expansion',
                              source_type='Company announcement', url='https://example.org/news')])


class Reader(TestCase):
    def test_directory_and_escaping(self):
        a = example('<script>alert(1)</script>')
        a['updates'][0].update(fact='<img src=x>', source_type='</div><iframe>')
        b = example('Sample Ltd', True)
        page = render([a,b])
        self.assertIn('All employers (2)', page)
        self.assertLess(page.index('Sample Ltd'), page.index('&lt;script&gt;'))
        self.assertNotIn('<img', page)
        self.assertNotIn('<iframe', page)
        self.assertEqual(page.count('<script>'), 1)
        self.assertNotIn('Obsolete summary', page)
        self.assertIn('Keep this caveat.', page)
        self.assertIn('noopener noreferrer', page)
        self.assertIn("default-src 'none'", page)
        self.assertNotIn('<script src=', page)

    def test_unsafe_links(self):
        for url in ('javascript:alert(1)', 'http://example.org', 'https://a.org@b.org',
                    'https://broken.org\\@example.org', 'https://[test', 'https://a.org/\npath', None):
            row = example()
            row['updates'][0]['url'] = url
            self.assertNotIn('href=', render([row]))

    def test_stale_snapshot_and_duplicate(self):
        a = example()
        a.update(hypothesis='Demand could be rising.', alternative='A role could be vacant.')
        a['timeline'] = [dict(type='event', text=a['updates'][0]['fact'], date='2025-06-15',links=[])]
        self.assertEqual(render([a]).count('Opened a second branch.'), 1)
        self.assertIn('A role could be vacant.', render([a]))
        a.update(fresh=False)
        page = render([a])
        self.assertNotIn('Demand could', page)
        self.assertNotIn('A role could', page)
        self.assertIn('Historical snapshot', page)
        a.update(updates=[], timeline=[])
        self.assertIn('Adverts only (1)', render([a]))

    def test_chart_and_source_dates(self):
        row = example()
        row['revenue_series'] = [
            dict(start=f'{y}-{m:02}-01', end=f'{y}-{m+2:02}-28',
                 value=4_123_567, method='derived' if m==10 else 'reported',
                 links=[dict(url='https://filings.example/source', label='2025-07-01')])
            for y,m in ((2024,1),(2024,4),(2024,7),(2024,10),(2025,1),(2025,4))]
        page = render([row])
        self.assertEqual(page.count('class="col"'), 6)
        self.assertIn('US$4,123,567', page)
        self.assertIn('filings.example · 2025-07-01', page)
        self.assertIn('Calculated from reported figures', page)
        row['revenue_series'].pop()
        self.assertNotIn('class="plot"', render([row]))

    def test_context_only_employer(self):
        r = example()
        r['updates'][0].update(kind='context', source_type='Event organiser')
        page = render([r])
        self.assertIn('It does not establish changes in staffing.', page)
        self.assertIn('Event organiser', page)
        self.assertIn('New sources (1)', page)
        self.assertNotIn('Possible explanation', page)

    def test_separate_financial_context(self):
        for kind in ('annual', 'interim', 'recurring'):
            r = example()
            r['updates'][0]['kind'] = kind
            page = render([r])
            self.assertIn('Financial context (1)', page)
            self.assertIn('Six quarters (0)', page)
            self.assertNotIn('Quarterly revenue', page)

    def test_review_hold(self):
        r = example()
        r['updates'][0]['kind'] = 'legal'
        page = render([r])
        self.assertIn('needs review alongside the recruitment data', page)
        self.assertIn('Hiring hypotheses (0)', page)
        self.assertNotIn('Possible explanation', page)
