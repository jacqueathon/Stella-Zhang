import json
import unittest
from render import grouping, render

class Search(unittest.TestCase):
    def setUp(self):
        self.row = dict(employer='Example',id='123',provider='greenhouse',title='Analyst',location='Tustin, CA',
                        county='Orange County',url='https://job-boards.greenhouse.io/example/jobs/123')
        self.data = dict(jobs=[self.row],failed=0,observed='2026-12-31T00:10:00Z')

    def test_keep_ids_in_same_role(self):
        self.data['jobs'].append(dict(self.row,id='124',url=self.row['url'][:-1]+'4'))
        groups=grouping(self.data)
        self.assertEqual(len(groups),1)
        self.assertEqual(len(groups[0][-1]),2)

    def test_deny_offsite_duplicated_or_mismatched_links(self):
        for url in ['https://not-an-employer.test/example/jobs/123',self.row['url']+'7',
                    self.row['url'].replace('https://','https://user@'),self.row['url']+'?ref=untrusted']:
            with self.assertRaises(ValueError):
                grouping(dict(self.data,jobs=[dict(self.row,url=url)]))
        with self.assertRaises(ValueError):
            grouping(dict(self.data,jobs=[self.row,dict(self.row,url=self.row['url'].replace('job-boards','boards'))]))

    def test_untrusted_text_remains_in_json(self):
        self.row['title']='</script><script>unexpected()</script>'
        page=render(self.data)
        self.assertNotIn(self.row['title'],page)
        payload=json.loads(page.split('id="payload">')[1].split('</script>')[0])
        self.assertEqual(payload['rows'][0][1],self.row['title'])
        self.assertEqual(payload['date'],'30 December 2026')

    def test_partial_coverage_visible(self):
        self.data.update(jobs=[],failed=2)
        self.assertIn('"failed":2',render(self.data))
