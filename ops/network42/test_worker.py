import os,unittest,uuid,threading
from concurrent.futures import ThreadPoolExecutor
from unittest.mock import patch
from bs4 import BeautifulSoup
import worker,psycopg
from sources import validate
from psycopg.rows import dict_row
def conn():
    db=psycopg.connect(os.environ['NET42_TEST_DSN'],autocommit=True,row_factory=dict_row)
    if db.info.host!='127.0.0.1' or db.info.dbname!='lab42clean':raise RuntimeError('isolated lab only')
    return db
class Scan(unittest.TestCase):
    def test_claim(self):
        with conn() as db:
            db.execute("truncate net42.work,net42.employers cascade")
            db.execute("insert into net42.employers values('Demo','{}')")
            for n in range(5):
                db.execute("insert into net42.sources(company,url,publisher,allowed) values('Demo',%s,'publisher',true)",('https://example.org/'+str(n),))
            db.execute('set role net42_worker')
            with self.assertRaises(psycopg.Error):db.execute("select * from net42.audit")
            db.execute("select net42.worker_setup()")
            kinds=[v['kind'] for v in db.execute('select kind from net42.work')]
        b=threading.Barrier(5)
        def run(i):
            with conn() as db:
                db.execute('set role net42_worker')
                b.wait()
                t=worker.claim(db,str(i),kinds)
                worker.refresh(db,t)
                return t['id']
        html='<h2>Robin Example</h2><p>Data Analyst</p>'
        with patch.object(worker,'fetch',return_value=(BeautifulSoup(html,'html.parser'),'robin example',{},42)),ThreadPoolExecutor(5) as pool:
            self.assertEqual(len(set(pool.map(run,range(5)))),5)
        with conn() as db:
            self.assertEqual(len(db.execute("select * from net42.work where state='done'").fetchall()),5)
            self.assertEqual(len(db.execute("select * from net42.proposals").fetchall()),5)
    def test_filter(self):
        for url in ['https://www.linkedin.com/in/synthetic','https://localhost','http://abc.example']:
            with self.assertRaises(ValueError):validate(url,{url})
        with self.assertRaises(ValueError):worker.assess('Demo',dict(name='Example',title='Analyst',sources=[]),{},[])
        src=dict(url='https://example.org',published=str(worker.TODAY),publisher='Demo',match=True,independent=True)
        r=dict(name='Robin Example',title='Analyst',sources=[src,src])
        self.assertEqual(worker.assess('Demo',r,{},[])[1],'partial')
        r['sources'][1]=dict(src,url='https://example.net',publisher='Other')
        self.assertEqual(worker.assess('Demo',r,{},[])[1],'verified')
        r['sources'][1]['broken']=True
        self.assertEqual(worker.assess('Demo',r,{},[])[1],'partial')
        r['conflict']=True
        self.assertEqual(worker.assess('Demo',r,{},[])[1],'conflict')
if __name__=='__main__':unittest.main(verbosity=2)
