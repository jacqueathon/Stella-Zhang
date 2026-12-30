import datetime as dt
import io
import json
import tempfile
import unittest
import zipfile
from unittest.mock import patch
from pathlib import Path

import collect as c
import health


class Research(unittest.TestCase):
    def test_stale(self):
        now = dt.datetime.now(dt.timezone.utc)
        row = dict(event='schedule', head_branch='main', status='completed', conclusion='success',
                   updated_at=(now-dt.timedelta(hours=11)).isoformat())
        manual = dict(row, event='workflow_dispatch', updated_at=now.isoformat())
        self.assertEqual(health.assess([manual,row],now,10)[0],'error')
        self.assertEqual(health.assess([dict(row,conclusion='failure'),row],now,12)[0],'warning')
        self.assertEqual(health.assess([row],now,12)[0],'notice')

    def test_region(self):
        self.assertTrue(c.relevant('Relativity Space, Inc.', ''))
        self.assertTrue(c.relevant('Example', 'Irvine'))
        self.assertFalse(c.relevant('Example', 'San Jose'))

    def test_california(self):
        sample = dict(name='Example', primarylocations='Irvine', dateagreementapprovedyyyymmdd='2024/02/29',
                      downloadlink='<a href="//other.example/test.pdf">', netincreaseoffulltimeemployees='123',
                      investments='$2', amountoftaxcredit='$1', amountrecaptured='$0', ___id___=1)
        with patch.object(c,'get',return_value=json.dumps([dict(value=sample)])):
            result, = c.california()
            self.assertEqual((result['source'],result['committed_jobs']),(c.CA,'123'))

    def test_sec_amendment(self):
        data = io.BytesIO()
        with zipfile.ZipFile(data,'w') as z:
            z.writestr('q/ISSUERS.tsv','ACCESSIONNUMBER\tIS_PRIMARYISSUER_FLAG\tENTITYNAME\tCITY\tSTATEORCOUNTRY\tCIK\n2\tYES\tTest\tIrvine\tCA\t42')
            z.writestr('q/FORMDSUBMISSION.tsv','ACCESSIONNUMBER\tTESTORLIVE\tSUBMISSIONTYPE\tFILING_DATE\n2\tLIVE\tD/A\t15-JAN-2025')
            z.writestr('q/OFFERING.tsv','ACCESSIONNUMBER\tPREVIOUSACCESSIONNUMBER\tTOTALOFFERINGAMOUNT\tTOTALAMOUNTSOLD\tINDUSTRYGROUPTYPE\n2\t1\t500\t20\tTechnology')
        row, = c.form_d(data.getvalue(), 'test')
        self.assertEqual((row['previous'],row['sold'],row['offered']),('1','20','500'))

    def test_fda(self):
        base = dict(k_number='K123456', applicant='Example', city='Tustin', state='CA',
                    device_name='Product', decision_date='2025-01-01', decision_code='SESE')
        pages = [json.dumps(dict(results=[r],meta=dict(results=dict(total=2))))
                 for r in (base,dict(base,decision_code='NSE'))]
        with patch.object(c,'get',side_effect=pages):
            self.assertEqual([r['id'] for r in c.fda()],['K123456'])

    def test_inventory(self):
        paths = ['data/date=2024-12-01/source=lever/part-0.parquet','../bad','data/date=2999-01-01/source=lever/a.parquet']
        meta = dict(sha='a'*40,siblings=[dict(rfilename=p) for p in paths])
        self.assertEqual([r['id'] for r in c.inventory(meta)],paths[:1])
        with self.assertRaises(ValueError):
            list(c.inventory(dict(meta,sha='main')))

    def test_catalogue(self):
        data = [dict(id='test/us-job-postings'),dict(id='test/us-job-postings-2',gated=True)]
        with patch.object(c,'get',return_value=json.dumps(data)):
            self.assertEqual([r['id'] for r in c.catalogue()],['test/us-job-postings'])

    def test_deduplicate(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.assertEqual(len(c.emit(Path(tmp),'batch',[dict(id='a')]*2)),1)
            with self.assertRaises(ValueError):
                c.emit(Path(tmp),'empty',[])

    def test_board_evidence(self):
        import duckdb
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp)/'example.parquet'
            with duckdb.connect() as db:
                db.execute("""copy (select 'sample' source_slug, link apply_url, ['Irvine, CA'] locations,
                            'lever:sample:'||i id, 'Data Analyst' title, 'full time' employment_type
                            from (values (1,'https://jobs.lever.co/sample/1?ref=x'),
                              (1,'https://jobs.lever.co/sample/1'),
                              (2,'https://jobs.lever.co/other/2'),
                              (3,'https://other.example/sample/3')) v(i,link))
                            to ? (format parquet)""",[str(path)])
            lead, = c.boards(path.read_bytes(), dict(provider='lever',date='2026-12-28',source='test'))
            self.assertEqual(lead['regional_ads'],1)
            self.assertEqual(lead['roles'],{'analytics':1})
            self.assertNotIn('?',lead['posting'])
