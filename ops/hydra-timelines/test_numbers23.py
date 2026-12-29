import unittest
from datetime import date

from numbers23 import compare

AS_OF = '2026-12-29'


def fixture(new=125000000, old=100000000):
    def metric(v):
        return dict(value=v, unit='USD', method='reported', sources=[{'ref': 0}])

    return dict(scope='issuer', upstream_status='deferred',
                sources=[dict(url='https://example.org/results', filed='2026-11-03')],
                quarters=[dict(start='2025-07-01', end='2025-09-30', metrics={'revenue': metric(old)}),
                          dict(start='2026-07-01', end='2026-09-30', metrics={'revenue': metric(new)})])


class NumberTests(unittest.TestCase):
    def test_reported_year_over_year(self):
        result = compare(fixture(), date.fromisoformat(AS_OF))
        self.assertEqual(result['comparisons'], [
            dict(metric='revenue', current_end='2026-09-30', prior_end='2025-09-30',
                 current=125000000, prior=100000000, unit='USD', change_pct=25.0)])
        self.assertIn('US$125m', result['text'])
        self.assertIn('SEC', result['notes'][0])

    def test_fiscal_weeks_and_incompatible_duration(self):
        r = fixture()
        r['quarters'][0].update(start='2025-06-29', end='2025-09-27')
        r['quarters'][1].update(start='2026-06-28', end='2026-09-26')
        self.assertIn('27 September 2025', compare(r, AS_OF)['text'])
        r['quarters'][0].update(start='2025-06-22')
        self.assertFalse(compare(r, AS_OF)['comparisons'])

    def test_no_fallback_to_unmatched_period(self):
        r = fixture()
        r['quarters'][0].update(start='2025-04-01', end='2025-06-30')
        self.assertIsNone(compare(r, AS_OF)['text'])
        r['quarters'].append(r['quarters'][1])
        self.assertFalse(compare(r, AS_OF)['comparisons'])

    def test_stale_or_not_yet_published(self):
        self.assertFalse(compare(fixture(), '2027-04-19')['comparisons'])
        self.assertTrue(compare(fixture(), '2027-04-18')['comparisons'])
        self.assertFalse(compare(fixture(), '2026-10-15')['comparisons'])

    def test_missing_or_invalid_inputs(self):
        self.assertFalse(compare(None, AS_OF)['comparisons'])
        for changes in [dict(value=float('nan')), dict(value=True), dict(sources=[]),
                        dict(unit='EUR'), dict(sources=[{'ref': -1}])]:
            r = fixture()
            r['quarters'][0]['metrics']['revenue'].update(changes)
            self.assertFalse(compare(r, AS_OF)['comparisons'])
        self.assertIsNone(compare(dict(fixture(), scope='separate_entity'), AS_OF)['text'])

    def test_calculated_and_negative_percentages_suppressed(self):
        for current, prior in [(5, 0), (-5, 1), (2, -5)]:
            row, = compare(fixture(current, prior), AS_OF)['comparisons']
            self.assertIsNone(row['change_pct'])
        r = fixture()
        r['quarters'][0]['metrics']['revenue'].update(method='derived', sources=[{'ref': 0}, {'ref': 0}])
        output = compare(r, AS_OF)
        self.assertIsNone(output['comparisons'][0]['change_pct'])
        self.assertIn('calculated', output['text'])

    def test_conflicting_figures_and_two_sentence_limit(self):
        r = fixture()
        for q in r['quarters']:
            for field in ('net_income', 'rd', 'operating_income'):
                q['metrics'][field] = q['metrics']['revenue'].copy()
        r['conflicts'] = [{'end': '2025-09-30', 'metric': 'revenue'}]
        result = compare(r, AS_OF)
        self.assertEqual(len(result['comparisons']), 3)
        self.assertNotIn('Revenue', result['text'])
        self.assertEqual(result['text'].count('.'), 2)
        self.assertTrue(any('discrepancies' in note for note in result['notes']))
