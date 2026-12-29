from datetime import date
import unittest
from prepare_import import prepare

TODAY = date(2026, 1, 1)
ROW = dict(employer="Smith's", website='https://example.org', date='2025-12-05',
           source_type='Company announcement', url='https://example.org/news/1',
           kind='product', fact="Smith's announced its first mobile application.")


class ImportTests(unittest.TestCase):
    def test_sql_scope(self):
        s = prepare([ROW], TODAY)
        self.assertIn('insert into hydra_intel.evidence_v24', s)
        self.assertIn("c.website=j->>'website'", s)
        self.assertIn('inserted <> jsonb_array_length(reviewed)', s)
        self.assertNotIn('on conflict', s)
        self.assertIn("Smith's", s)

    def test_records(self):
        for bad in ([], [ROW, ROW], [dict(ROW, name='unwanted')], [{}], [None]):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                prepare(bad, TODAY)

    def test_rejected_inputs(self):
        for k, values in {
            'url': ['http://example.org/a','https://a@b.org/z','https://a.org/ hi'],
            'date': ['2026-01-02', '2023-01-01', '2025-13-01'],
            'fact': ['Apply now to this employer.', 'x', 'A product with $batch$ inside.',
                     'This is $op$ invalid data.']
        }.items():
            for v in values:
                with self.subTest(value=v), self.assertRaises(ValueError):
                    prepare([dict(ROW, **{k:v})], TODAY)
