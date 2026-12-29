"""Offline fictional filings for the Hydra Intel SEC normaliser."""
import unittest

from finance import from_cache, parse_sec


AS_OF = '2026-12-29'
CIK = 123
REVENUE = 'Revenues'


def filing(start='2025-01-01', end='2025-03-31', value=50, form='10-Q',
           filed='2025-05-05', seq=1):
    row = dict(end=end, val=value, form=form, filed=filed, accn=f'0000000123-25-{seq:06d}')
    if start:
        row['start'] = start
    return row


def annual(value=400):
    return filing(end='2025-12-31', value=value, form='10-K', filed='2026-02-12', seq=4)


def nine(value=270):
    return filing(end='2025-09-30', value=value, filed='2025-11-02', seq=3)


def data(**tags):
    return dict(cik='0000000123', facts={'us-gaap':{k:{'units':{'USD':v}} for k,v in tags.items()}})


def parse(*rows):
    return parse_sec(data(Revenues=rows), CIK, AS_OF)


def cached(row, cik=CIK, tag=REVENUE):
    facts = dict(cik=cik, usd={tag:row['val']}, form=row['form'], filed=row['filed'],
                 start=row['start'], duration='quarter')
    return dict(facts=facts, period=row['end'], accn=row['accn'])


class SecTests(unittest.TestCase):
    def test_as_of_and_issuer_binding(self):
        with self.assertRaises(ValueError):
            parse_sec(data(), 100, AS_OF)
        self.assertFalse(from_cache([cached(filing(), cik=999)], CIK, AS_OF))
        self.assertFalse(parse_sec(data(Revenues=[filing()]), CIK, '2025-04-30'))

    def test_no_unlabelled_cumulative_periods(self):
        self.assertFalse(parse(annual(), filing(end='2025-06-30', filed='2025-08-01')))
        self.assertFalse(parse(nine(), dict(annual(), form='10-Q')))
        self.assertFalse(parse(dict(nine(), start='2025-01-02'), annual()))
        self.assertFalse(parse_sec(data(Revenues=[annual()], SalesRevenueNet=[nine()]), CIK, AS_OF))

    def test_derived_q4_preserves_accessions_and_periods(self):
        result, = parse(nine(274.3), annual(400.5))
        self.assertEqual((result['start'],result['end']), ('2025-10-01','2025-12-31'))
        rev = result['metrics']['revenue']
        self.assertEqual((rev['value'],rev['unit'],rev['method']), (126.2,'USD','derived'))
        self.assertEqual([s['accession'] for s in rev['sources']], [annual()['accn'], nine()['accn']])
        self.assertTrue(rev['sources'][0]['url'].endswith('/0000000123-25-000004-index.htm'))

    def test_cache_three_contiguous_quarters_and_gap(self):
        first = filing(value=70)
        second = filing('2025-04-01','2025-06-30',80, filed='2025-07-21',seq=2)
        third = dict(nine(90),start='2025-07-01')
        rows = [cached(r) for r in (first, second, third, annual())]
        q4 = from_cache(rows, CIK, AS_OF)[0]['metrics']['revenue']
        self.assertEqual((q4['value'],len(q4['sources'])), (160,4))
        rows[1]['facts']['start'] = '2025-04-02'
        self.assertEqual(from_cache(rows, CIK, AS_OF)[0]['end'], '2025-09-30')

    def test_fiscal_calendar_and_negative_income(self):
        y = filing('2025-02-01','2026-01-31',80,'10-K','2026-03-01')
        m = filing('2025-02-01','2025-10-31',100,'10-Q','2025-12-01')
        result, = parse_sec(data(NetIncomeLoss=[m,y]),CIK,AS_OF)
        self.assertEqual(result['start'], '2025-11-01')
        self.assertEqual(result['metrics']['net_income']['value'], -20)

    def test_reported_override_and_latest_amendment(self):
        explicit = dict(annual(129), start='2025-10-01')
        revised = dict(explicit, val=128, form='10-K/A', filed='2026-03-24')
        result, = parse(revised, nine(), annual(), explicit)
        m = result['metrics']['revenue']
        self.assertEqual((m['value'],m['method']), (128,'reported'))

    def test_later_restatement_requires_reconciliation(self):
        later = dict(nine(), filed='2026-11-04', accn='0000000123-26-000003')
        self.assertEqual(len(parse(annual(), nine(), later)), 1)
        self.assertFalse(parse(annual(), nine(), dict(later,val=320)))
        self.assertFalse(parse(annual(), nine(), dict(nine(),val=320)))

    def test_balance_sheet_and_headcount_are_point_in_time_only(self):
        point = dict(annual(820), start=None)
        cash = 'CashAndCashEquivalentsAtCarryingValue'
        obj = data(Revenues=[nine(), annual()], **{cash:[point,annual(500),nine(100)]})
        obj['facts']['dei']={'EntityNumberOfEmployees':{'units':{'people':[dict(point,val=125)]}}}
        result, = parse_sec(obj,CIK,AS_OF)
        metrics = result['metrics']
        self.assertEqual((metrics['headcount']['value'],metrics['headcount']['unit']), (125,'people'))
        self.assertEqual((metrics['cash']['value'],metrics['cash']['method']), (820,'reported'))
        self.assertFalse(parse_sec(data(**{cash:[point]}),CIK,AS_OF))

    def test_bad_inputs_and_non_usd_excluded(self):
        self.assertFalse(parse(*[dict(filing(), **kw) for kw in (
            dict(form='8-K'),dict(val=True),dict(val=float('nan')),dict(accn='bad'),
            dict(filed='not-a-date'),dict(start=None),dict(end='2026-01-01'))]))
        obj=data(Revenues=[filing()])
        obj['facts']['us-gaap'][REVENUE]['units']={'EUR':[filing()]}
        self.assertFalse(parse_sec(obj, CIK, AS_OF))

    def test_capex_rd_stock_and_sales_marketing(self):
        obj=data(ShareBasedCompensation=[filing()], SellingAndMarketingExpense=[filing()],
                 ResearchAndDevelopmentExpense=[filing()], PaymentsToAcquirePropertyPlantAndEquipment=[filing()],
                 SellingGeneralAndAdministrativeExpense=[filing(value=999)])
        result, = parse_sec(obj,CIK,AS_OF)
        self.assertEqual(set(result['metrics']), {'stock_comp','sales_marketing','rd','capex'})
        self.assertEqual(result['metrics']['sales_marketing']['value'],50)

    def test_latest_twelve_sorted(self):
        rows=[filing(f'{year}-01-01',f'{year}-03-31',filed=f'{year}-04-22') for year in range(2010,2026)]
        result=parse(*rows)
        self.assertEqual(len(result),12)
        self.assertEqual((result[0]['end'], result[-1]['end']), ('2025-03-31','2014-03-31'))


if __name__ == '__main__':
    unittest.main()
