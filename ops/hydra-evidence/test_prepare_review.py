from datetime import date
from unittest import TestCase

from prepare_review import build


def example():
    url = 'https://example.com/news/story'
    return dict(records=[dict(employer='Example Co', website='https://example.com',
        date='2026-01-03', kind='context', source_type='Company announcement',
        url=url, fact='The company described a new office.', tokens=['a'*32])],
        notes=[dict(employer='Example Co', urls=[url], question='Which team would I join?',
            review='Verify the project dates before release.',
            context='The company did not state the size of the team.')])


class ReviewBatch(TestCase):
    def test_whole_transaction(self):
        sql = build(example(),date(2026,1,4))
        self.assertTrue(sql.startswith('begin;') and sql.endswith('commit;'))
        self.assertLess(sql.index('insert into hydra_intel.lead_links_v25'),
                        sql.index('insert into hydra_intel.evidence_v24'))
        self.assertIn('Pilot roster or citation mismatch', sql)

    def test_incomplete_or_unsafe_input(self):
        for field, key, bad in [
            ('records','tokens',[]), ('records','tokens',['unexpected']),
            ('records','tokens',['a'*32]*2), ('notes','urls',[]),
            ('notes','urls',['http://example.org']),
            ('notes','question','Apply now?'), ('notes','context','$review$'),
            ('records','date','2026-02-01')]:
            package=example()
            package[field][0][key]=bad
            with self.subTest(key=key), self.assertRaises(ValueError):
                build(package,date(2026,1,4))

    def test_recheck_without_new_evidence(self):
        batch = example()
        batch['records'] = []
        batch['expected_checks'] = {'Example Co':'2026-01-03T12:00:00Z'}
        sql = build(batch, date(2026,1,4))
        self.assertNotIn('insert into hydra_intel.evidence_v24', sql)
        self.assertIn('2026-01-03T12:00:00Z', sql)
        self.assertIn('checked_at=(prior->>excluded.employer)', sql)
