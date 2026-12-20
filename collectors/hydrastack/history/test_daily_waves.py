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
                    history=[dict(employer='A', company_id='a', source_type='x', quarter='2026-10-01',
                                  new_titles=['Marketing manager'], covered=False)],
                    feed=[dict(employer='B', titles=[['Marketing manager', 2]], observed='today')])
        rows, audit = calculate(data)
        self.assertEqual(rows, [dict(employer='B', total=2, observed='today',
                                     functions=1, unknown=0, matched=2, seasonal=dict(year=2027, quarters={}))])
        self.assertFalse(audit['private_only'])


class OutlookTest(unittest.TestCase):
    def test_two_known_seasons_required(self):
        from seasonal import seasonal
        from datetime import date
        now = date(2026, 12, 19)
        t = {i: [1] for i in range(2024*4, 2026*4+3)}
        for hits in range(3):
            self.assertEqual(seasonal(t, [], now)[1], dict(kind='observed', hits=hits))
            t[(2025+hits)*4] = [1, 2, 3]*5
        t[2024*4] = None
        self.assertNotIn(1, seasonal(t, [], now))
        self.assertNotIn(4, seasonal(t, [], now))

    def test_do_not_pool_or_use_unfinished_quarters(self):
        from seasonal import seasonal
        from datetime import date
        rows = [dict(provider=p, y=y, q=q, ads=15, groups=4, multi=3)
                for p, y, q in [('x', 2025, 1), ('y', 2026, 1), ('x', 2026, 4)]]
        self.assertEqual(seasonal(None, rows, date(2026, 12, 19)),
                         {1: dict(kind='sample', periods=[[2026, 15, 4, 3]])})
        self.assertNotIn(1, seasonal(None, rows, date(2027, 1, 1)))
