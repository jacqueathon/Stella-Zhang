import unittest,sqlite3,subprocess,tempfile,os
from pathlib import Path
import archive as a

class Archive(unittest.TestCase):
    def setUp(self):
        self.db=sqlite3.connect(":memory:")
        a.start(self.db)
        self.rows=[(name,"1",dict.fromkeys(cols,"同じ\ntext")|{"metadata_json":'{"x":1.20}'}) for name,(_,_,cols) in a.TABLES.items()]
    def test_full(self):
        a.capture(self.db,"1",self.rows)
        a.capture(self.db,"2",self.rows)
        self.assertEqual(self.db.execute("select count(*) from bodies").fetchone()[0],1)
        self.assertEqual(self.db.execute("select count(*) from changes").fetchone()[0],4)
        self.assertEqual(list(a.restore(self.db,2)),sorted(self.rows))
    def test_changes(self):
        old=self.rows+[("jobs","2",{"description":""})]
        a.capture(self.db,"1",old)
        new=self.rows[1:]+[("jobs","1",{"description":None})]
        a.capture(self.db,"2",new)
        a.capture(self.db,"3",old)
        for n,r in enumerate([old,new,old],1):
            self.assertEqual(list(a.restore(self.db,n)),sorted(r))
    def test_reject(self):
        with self.assertRaises(ValueError):
            a.capture(self.db,"1",self.rows[1:])
        with self.assertRaises(sqlite3.IntegrityError):
            a.capture(self.db,"2",self.rows*2)
        self.assertEqual(self.db.execute("select count(*) from snapshots").fetchone()[0],0)
    def test_tamper(self):
        a.capture(self.db,"1",self.rows)
        self.db.execute("update bodies set z=?",(a.zlib.compress(b'changed'),))
        with self.assertRaises(ValueError):
            a.verify(self.db,1)
    def test_build(self):
        with tempfile.TemporaryDirectory() as tmp:
            def git(*args):
                return subprocess.check_output(["git",*args],cwd=tmp,text=True).strip()
            def commit(file):
                p=Path(tmp,file)
                p.parent.mkdir(exist_ok=True)
                p.write_text('test')
                git("add","-A")
                git("-c","user.name=Fixture","-c","user.email=test@example.invalid","commit","-qm","test")
                return git("rev-parse","HEAD")
            def check(base):
                return subprocess.run(["sh",str(Path(__file__).with_name("skip.sh").resolve())],cwd=tmp,
                    env={**os.environ,"VERCEL_GIT_PREVIOUS_SHA":base}).returncode
            git("init","-q")
            base=commit("dist/app.js")
            commit("docs/help.md")
            self.assertEqual(check(""),1)
            self.assertEqual(check(base),0)
            commit("dist/index.html")
            commit("ops/notes.md")
            self.assertEqual(check(base),1)
