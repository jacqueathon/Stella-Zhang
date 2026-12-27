import json
import unittest
from datetime import date

from render import render, HERE
from sentiment import aggregate


class Intake(unittest.TestCase):
    today = date(2026, 12, 26)

    def rows(self, n):
        return [dict(employer='Demo', topic='progression', consent=True, date='2026-12-20',
                     employment='former', token=f'{i:032x}', rating='mixed') for i in range(n)]

    def test_threshold(self):
        self.assertEqual(aggregate(self.rows(9), {'Demo'}, self.today), [])
        report = aggregate(self.rows(10), {'Demo'}, self.today)
        self.assertEqual(report[0]['counts'], {'mixed': 10})
        self.assertNotIn('token', str(report))

    def test_reject(self):
        for change in [dict(consent=False), dict(employer='Unknown'), dict(text='private'),
                       dict(token='123'), dict(topic='Other'), dict(employment='applicant')]:
            with self.assertRaises(ValueError):
                aggregate([{**self.rows(1)[0], **change}], {'Demo'}, self.today)

    def test_duplicate(self):
        with self.assertRaises(ValueError):
            aggregate(self.rows(1)*10, {'Demo'}, self.today)

    def test_dates(self):
        for d in ('2026-12-27', '2025-12-01'):
            self.assertEqual(aggregate([dict(r, date=d) for r in self.rows(12)], {'Demo'}, self.today), [])

    def test_workforce(self):
        for item in json.loads((HERE/'workforce.json').read_text()).values():
            a, b = item['observations']
            expected = b['value']-a['value'] if a['relation']==b['relation']=='exact' else None
            self.assertEqual(item['delta'], expected)

    def test_roster(self):
        with self.assertRaises(ValueError):
            render({'employers': [dict(name='Same', titles=['test'])]*95})

    def test_links(self):
        from render import validate
        for url in ['https://www.reddit.com.evil.com/r/x/comments/y',
                    'https://www.reddit.com/r/x/comments/y?token=bad']:
            with self.assertRaises(ValueError):
                validate({'Demo': {'reddit': [url]}}, {'Demo'})
