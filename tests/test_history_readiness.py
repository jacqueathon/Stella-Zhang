import sys
import unittest
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'collectors/hydrastack/history'))
from import_licensed_counts import validated, resolve
from history_backtest import evaluate, wave


class Readiness(unittest.TestCase):
    def months(self, months):
        with TemporaryDirectory() as d:
            p = Path(d)/'test.csv'
            p.write_text('employer,month_start,postings,scope,export_ref\n'+
                         ''.join(f'A,2023-{i:02}-01,0,US,v1\n' for i in months))
            return list(validated(p))

    def test_zero(self):
        self.assertEqual(self.months([3,1,2]), [('A',date(2023,1,1),0,'US','v1')])

    def test_months(self):
        for m in ([1,2], [1,2,2], [1,2,4]):
            with self.assertRaises(ValueError):
                self.months(m)

    def test_resolution(self):
        rows = self.months([1,2,3])
        self.assertEqual(resolve(rows,['a'])[0][0],'a')
        for names in (['B'],['A','a']):
            with self.assertRaises(ValueError):
                resolve(rows,names)
        with self.assertRaises(ValueError):
            resolve(rows*2,['A'])

    def series(self):
        return [('A', date(2023+i//4,1+3*(i%4),1),10,'US','v1') for i in range(9)]

    def test_walk_forward(self):
        rows = self.series()
        rows[-1] = ('A',date(2025,1,1),20,'US','v1')
        report = evaluate(rows)
        self.assertEqual(report[0]['seasonal_mae'],10)
        self.assertAlmostEqual(report[0]['seasonal_wave_brier'],4/9)
        self.assertIsNone(report[1]['previous_mae'])
        self.assertFalse(wave(4,0))
        self.assertTrue(wave(25,20))

    def test_gaps_scopes_and_revisions(self):
        rows = self.series()
        rows[1] = ('A',date(2023,4,1),10,'CA','v1')
        self.assertTrue(all(not r['folds'] for r in evaluate(rows)))
        with self.assertRaises(ValueError):
            evaluate(rows+[(*rows[0][:-1],'v2')])


if __name__ == '__main__':
    unittest.main()
