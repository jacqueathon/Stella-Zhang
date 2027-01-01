"""Use only a fresh local database named lab with the development schema."""
import os,uuid,unittest,psycopg,threading,time
from concurrent.futures import ThreadPoolExecutor
from psycopg.types.json import Jsonb
from statistics import median
def uid():return str(uuid.uuid4())
admin=uid()
members=[uid() for _ in range(5)]
def conn():
    db=psycopg.connect(os.environ['NET42_TEST_DSN'])
    assert db.info.dbname=='lab' and db.info.host=='127.0.0.1'
    return db
def sql(s,a=()):
    with conn() as db:
        cur=db.execute(s,a)
        return cur.fetchall() if cur.description else []
def call(actor,op,**kw):
    with conn() as db:
        db.execute("set local role authenticated")
        db.execute("select set_config('request.jwt.claim.sub',%s,true)",(actor,))
        return db.execute("select public.net42_review(%s)",(Jsonb(dict(op=op,**kw)),)).fetchone()[0]
def vote(actor,p,action='1',**extra):
    return call(actor,action,id=p['id'],version=p['version'],tx=extra.pop('tx',uid()),**extra)
class Team(unittest.TestCase):
    def setUp(self):
        sql('truncate net42.people,net42.access_list,net42.audit,net42.deferred cascade')
        sql("insert into net42.access_list values(%s,'admin')",(admin,))
        call(admin,'sample',value='0',tx=uid())
        for m in members:call(admin,'grant',value=m,tx=uid())
        sql("""insert into net42.people(id,card,status) select i::text,jsonb_build_object('Name','Test '||i,'Employer','Demo','Title','Staff','Source','synthetic'),'pending' from generate_series(1,12) i""")
        sql("insert into net42.queue(person) select id from net42.people")
    def test_concurrent(self):
        gate=threading.Barrier(5)
        def claim(m):
            gate.wait()
            return call(m,'claim')
        with ThreadPoolExecutor(5) as pool:
            cards=list(pool.map(claim,members))
            self.assertEqual(len(set(x['id'] for x in cards)),5)
            self.assertEqual(cards[0]['id'],call(members[0],'claim')['id'])
            with self.assertRaises(psycopg.Error):vote(members[1],cards[0])
            tx=uid()
            list(pool.map(lambda x:vote(members[0],cards[0],tx=tx),range(5)))
            self.assertEqual(sql("select count(*) from net42.audit where action='1'")[0][0],1)
            with self.assertRaises(psycopg.Error):vote(members[0],cards[0])
    def test_access(self):
        m=members[0]
        for a,op in [(uid(),'claim'),(uid(),'stats'),(m,'grant'),(m,'revoke'),(m,'secondary'),(m,'sample')]:
            with self.assertRaises(psycopg.errors.InsufficientPrivilege):call(a,op,value=uid(),tx=uid())
        for t in ['audit','people','queue','access_list','evidence']:
            with self.assertRaises(psycopg.Error),conn() as db:
                db.execute("set local role authenticated")
                db.execute('select * from net42.'+t)
        self.assertIsNone(call(m,'stats')['accounts'])
        p=call(m,'claim')
        call(admin,'revoke',tx=uid(),value=m)
        with self.assertRaises(psycopg.Error):vote(m,p)
        self.assertEqual(p['id'],call(members[1],'claim')['id'])
    def test_lease(self):
        m=members[0];p=call(m,'claim')
        call(m,'renew',id=p['id'],version=p['version'])
        sql("update net42.queue set lease=now()-interval '1 minute' where owner_id=%s",(m,))
        self.assertEqual(p['id'],call(members[1],'claim')['id'])
        with self.assertRaises(psycopg.Error):vote(m,p)
    def test_qc(self):
        call(admin,'sample',value='100',tx=uid())
        a,b=members[:2];p=call(a,'claim')
        vote(a,p,'4',value='New analyst')
        sql("update net42.queue set priority=200 where stage='second'")
        self.assertNotEqual(call(a,'claim')['id'],p['id'])
        second=call(b,'claim')
        self.assertEqual(second['card'],p['card'])
        self.assertNotIn('New analyst',str(second))
        self.assertNotIn('New analyst',str(call(b,'stats')))
        vote(b,second,'1')
        self.assertEqual(call(admin,'stats')['conflicts'],1)
        res=call(admin,'claim')
        self.assertEqual(res['stage'],'resolve')
        self.assertEqual(len(res['dispute']),2)
        vote(admin,res,'4',value='Data Analyst')
        self.assertEqual(call(admin,'stats')['conflicts'],0)
        self.assertEqual(len(call(admin,'stats')['quality']),2)
    def test_actions(self):
        m=members[0]
        for act in ['1','2','3','4','5','6','skip']:
            p=call(m,'claim');t=uid()
            vote(m,p,act,value='Replacement',tx=t)
            self.assertNotEqual(call(m,'claim')['id'],p['id'])
            with self.assertRaises(psycopg.Error):call(members[1],'undo',previous=t,id=p['id'],tx=uid())
            call(m,'undo',previous=t,id=p['id'],tx=uid())
            self.assertEqual(call(m,'claim')['card'],p['card'])
            with self.assertRaises(psycopg.Error):vote(m,p)
    def test_sharing(self):
        a=members[0]
        with self.assertRaises(psycopg.Error):call(a,'claim',account=members[2])
        sql("""update net42.people set card=card||'{"LinkedIn":"https://www.linkedin.com/in/synthetic-only"}'::jsonb""")
        p=call(a,'claim')
        vote(a,p,matched=True)
        sql("update net42.people set publication='eligible' where id=%s",(p['id'],))
        sql("insert into net42.evidence(person,url,publisher,claims) select id,'https://example.org','Demo',card from net42.people")
        sql("insert into net42.approved select id,k,card->>k,'https://example.org',current_date+1 from net42.people,unnest(array['Name','Employer','Title','LinkedIn']) k")
        self.assertFalse(sql("select * from net42.shared"))
        sql("update net42.evidence set rights=true")
        self.assertEqual(len(sql("select * from net42.shared")),1)
        sql("update net42.approved set valid_until=current_date-1 where field='LinkedIn'")
        self.assertFalse(sql("select * from net42.shared"))
    def test_paste(self):
        a,b=members[:2]
        p=call(a,'claim')
        invalid='https://www.linkedin.com/company/test'
        self.assertIn('invalid',vote(a,p,profile=invalid))
        url='https://www.linkedin.com/in/test-synthetic-profile'
        tx=uid()
        self.assertTrue(vote(a,p,profile=url,tx=tx)['ok'])
        card=sql('select card from net42.people where id=%s',(p['id'],))[0][0]
        self.assertEqual(card['LinkedIn'],url)
        self.assertNotEqual(card['ProfileStatus'],'Reviewer matched')
        other=call(b,'claim')
        self.assertIn('invalid',vote(b,other,profile=url))
        call(a,'undo',previous=tx,tx=uid(),id=p['id'])
        self.assertEqual(call(a,'claim')['card'],p['card'])
        call(admin,'sample',tx=uid(),value='100')
        vote(b,other,profile=url,matched=True)
        sql("update net42.queue set priority=200 where stage='second'")
        second=call(members[2],'claim')
        self.assertNotIn(url,str(second))
        vote(members[2],second,profile=url+'2',matched=True)
        self.assertEqual(call(admin,'stats')['conflicts'],1)
    def test_load(self):
        sql("""insert into net42.people(id,card,status) select i::text,jsonb_build_object('Name','Test '||i,'Employer','Demo'),'pending' from generate_series(13,11460) i""")
        sql("insert into net42.queue(person) select id from net42.people on conflict do nothing")
        times=[]
        for i in range(20):
            m=members[i%5];p=call(m,'claim')
            vote(m,p)
            start=time.perf_counter()
            self.assertNotEqual(call(m,'claim')['id'],p['id'])
            times.append((time.perf_counter()-start)*1000)
        print('Claim ms median / maximum',round(median(times),1),round(max(times),1))
if __name__=='__main__':unittest.main(verbosity=2)
