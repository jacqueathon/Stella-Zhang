from datetime import date
import json
from pathlib import Path
import unittest
from unittest.mock import patch
import engine
import worker

TODAY='2026-12-29'


def source(name='Roku'):
    cfg=engine.DIRECTORY[name]
    return dict(name=name,id='one',website=cfg['website'],cik=cfg['cik'],cache=[],
                quarters=[],sec_status='blocked')


def snapshot(row,ir=None):
    return engine.build([row],ir or {},TODAY)['one']


def filing(amount,method='reported'):
    return dict(start='2026-01-01',end='2026-03-31',metrics={
        'revenue':dict(value=amount,method=method,unit='USD',sources=[{}])})


class Integration(unittest.TestCase):
    def test_complete_baseline(self):
        for name,cfg in engine.DIRECTORY.items():
            self.assertTrue(engine.official(cfg['url'],cfg))
            record=snapshot(source(name))
            if cfg['cik']:
                self.assertGreaterEqual(len(record['quarters']),2)
                for period in record['quarters']:
                    for metric in period['metrics'].values():
                        for ref in metric['sources']:
                            url=record['sources'][ref['ref']]['url']
                            self.assertTrue(engine.official(url,cfg))
            else:
                self.assertEqual(record['scope'],'ir_only')
                self.assertFalse(record['quarters'])

    def test_restatement_conflict(self):
        periods,issues=engine.reconcile([filing(110000),filing(108000)])
        self.assertFalse(periods)
        self.assertEqual(issues[0]['reason'],'different_amounts')
        periods,issues=engine.reconcile([filing(110000),filing(109000,'derived')])
        self.assertEqual(periods[0]['metrics']['revenue']['value'],110000)
        self.assertEqual(issues[0]['reason'],'reported_over_derived')

    def test_outage_and_separate_entities(self):
        blocked={'Roku':dict(status='blocked',documents=[],quarters=[])}
        self.assertEqual(snapshot(source(),blocked)['consecutive'],8)
        for other in ['Plug','Rivian and Volkswagen Group Technologies','Twitch','Zoox','PlayStation Global']:
            self.assertFalse(snapshot(dict(source(),name=other))['quarters'])
        self.assertFalse(snapshot(dict(source(),website='https://other.example'))['quarters'])
        self.assertFalse(snapshot(dict(source(),cik=42))['quarters'])

    def test_gap(self):
        q=snapshot(source())['quarters']
        self.assertEqual(engine.consecutive(q[:2]+q[3:]),2)

    def test_non_calendar_and_derived(self):
        q=snapshot(source('Reformation'))['quarters']
        self.assertEqual(q[0]['end'],'2026-09-26')
        self.assertEqual(engine.consecutive(q),8)
        record=snapshot(source('SpaceX'))
        q4=record['quarters'][3]
        result=q4['metrics']['revenue']
        self.assertEqual((q4['end'],result['value'],result['method']),('2025-12-31',4960000000,'derived'))
        self.assertEqual(len(result['sources']),2)

    def test_reit(self):
        row=source('Rexford Industrial')
        row['cache']=[{'period':'2026-09-30','accn':'0001571283-26-000064',
                       'facts':dict(cik=row['cik'],start='2026-07-01',filed='2026-10-27',form='10-Q',
                                    usd={'RevenueFromContractWithCustomerExcludingAssessedTax':0,
                                         'Revenues':239103000})}]
        self.assertEqual(snapshot(row)['quarters'][0]['metrics']['revenue']['value'],239103000)

    def test_candidate_not_automatically_accepted(self):
        lead={'Roku':dict(status='ok',documents=[],quarters=[filing(1)])}
        row=snapshot(source(),lead)
        self.assertEqual(row['review_only'],[filing(1)])
        self.assertNotEqual(row['quarters'],[filing(1)])

    def test_wrong_project_and_foreign_link(self):
        with patch.dict('os.environ',SUPABASE_URL='https://other.invalid'):
            with self.assertRaises(ValueError):
                worker.rpc('save',{})
        with self.assertRaises(ValueError):
            snapshot(source(),{'Roku':dict(status='ok',documents=[{'url':'https://example.org'}],quarters=[])})
        with self.assertRaises(ValueError):
            engine.build([source(),source()],{},TODAY)
