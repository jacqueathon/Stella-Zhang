import unittest
from daily_waves import activity, calculate


class ActivityTest(unittest.TestCase):
    def test_unknown_stays_in_denominator(self):
        self.assertEqual(activity([(-1, 5), (0, 1), (0, 1), (1, 1)]),
                         dict(total=8, matched=2, functions=1, unknown=5))
        for rows in ([], [(0, 0)], [(1, -2)], [(24, 1)]):
            with self.assertRaises(ValueError):
                activity(rows)

    def test_feed_independent_of_history(self):
        data = dict(at='2026-12-19T20:00:00+00:00',
                    history=[dict(company_id='a', source_type='x', quarter='2026-10-01',
                                  new_titles=['Marketing manager'], covered=False)],
                    feed=[dict(employer='B', titles=[['Marketing manager', 2]], observed='today')])
        rows, audit = calculate(data)
        self.assertEqual(rows, [dict(employer='B', total=2, observed='today',
                                     functions=1, unknown=0, matched=2)])
        self.assertFalse(audit['private_only'])
