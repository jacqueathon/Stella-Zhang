import io
import json
import unittest
from datetime import date
from collect import transactions, qwi, qcew, sec, tasks, quarter

NOW = date(2026,12,26)


def tx(mod, cents, name='ROCKET LAB USA INC', uei='EUXNBKLC23G1'):
    return {'Recipient Name':name,'Recipient UEI':uei,'generated_internal_id':'award',
            'Mod':mod,'Action Date':'2025-03-11','Transaction Amount':cents/100}


def pages(*groups):
    n=0
    def fetch(url,body):
        nonlocal n
        n += 1
        return io.StringIO(json.dumps(dict(results=groups[n-1],page_metadata=dict(page=1,hasNext=n<len(groups)))))
    return fetch


def run(*groups):
    return list(transactions('Rocket Lab',quarter(NOW),pages(*groups)))


class Market(unittest.TestCase):
    def test_recipients(self):
        self.assertEqual(run([tx('0',500,uei='UNKNOWN'),tx('1',1,name='Someone else')]),[])

    def test_modifications(self):
        facts = run([tx('0',501),tx('1',-305)])[0]['facts']
        self.assertEqual(facts,dict(transactions=2,net_cents=196,positive_cents=501,negative_cents=-305))

    def test_date_boundary(self):
        old=tx('2',100)
        old['Action Date']='2025-02-28'
        facts=run([tx('1',400),old],[old])[0]['facts']
        self.assertEqual(facts['net_cents'],500)
        with self.assertRaises(ValueError):
            run([old],[old])

    def test_unstable(self):
        with self.assertRaises(ValueError):
            run([tx('0',1),tx('0',1)])

    def test_qwi_flags(self):
        header='geography,industry,sex,agegrp,year,quarter,ownercode,seasonadj,HirA,sHirA,Sep,sSep\n'
        data='06059,54,0,A00,2024,1,A05,U,0,1,400,5\n'
        rows=list(qwi(io.StringIO(header+data+data.replace('A00','A01')+data.replace('06059','06001')),NOW))
        self.assertEqual(len(rows),1)
        self.assertEqual(rows[0]['facts'],{'hires':0})

    def test_qcew_private_only(self):
        header='area_fips,own_code,size_code,industry_code,year,qtr,disclosure_code,month3_emplvl,avg_wkly_wage,qtrly_estabs\n'
        data='06037,5,0,54,2024,2,,100,2000,15\n'
        rows=list(qcew(io.StringIO(header+data+data.replace(',,',',N,')+data.replace(',5,',',1,')),'06037',date(2024,4,1)))
        self.assertEqual(len(rows),1)
        self.assertEqual(rows[0]['facts']['jobs_end'],100)

    def test_sec_versions(self):
        base=dict(form='10-Q',start='2023-01-01',end='2023-03-31',filed='2023-04-30',accn='a',val=10)
        vals=[base,dict(base,form='10-Q/A',accn='b',val=11),dict(base,end='2023-06-30',filed='2023-07-31'),
              dict(base,filed='2027-01-01')]
        doc={'cik':1099800,'entityName':'Edwards','facts':{'us-gaap':{'NetIncomeLoss':{'units':{'USD':vals}}}}}
        rows=list(sec(doc,'Edwards Lifesciences',NOW))
        self.assertEqual([r['facts']['usd']['NetIncomeLoss'] for r in rows],[10,11])
        with self.assertRaises(ValueError):
            list(sec(doc,'Rivian',NOW))

    def test_window(self):
        self.assertEqual(len(list(tasks('qcew',NOW))),38)
        self.assertEqual(quarter(NOW),date(2026,10,1))
