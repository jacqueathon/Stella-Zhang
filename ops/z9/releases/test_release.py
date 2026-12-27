import unittest
import io
import json
import tempfile
from pathlib import Path
import zipfile
from unittest.mock import Mock, patch
import updater as u


class Release(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        for f in u.DATA:
            (self.folder / f).write_bytes(b"private-local-data")
        self.doc = json.loads(Path("approved.json").read_bytes())
        self.v = self.doc["version"]
        self.asset = Path(f"z2-worker-{self.v}.zip").read_bytes()
        self.m = Mock(ROOT=self.folder)
        self.m.running.return_value = self.m.active.return_value = False
        self.m.current.return_value = self.folder
        self.m.version.return_value = (9, 0, 0)

    def getter(self, owner=313173123):
        base = dict(ref="main",repo=dict(full_name=u.REPO))
        pr = dict(merged=True,merged_by=dict(id=owner),base=base,merge_commit_sha="b"*40)
        return Mock(side_effect=[json.dumps([dict(sha="a"*40)]),
                                 json.dumps([dict(base=base,merged_at="today",number=1)]),
                                 json.dumps(pr),json.dumps(self.doc),json.dumps(self.doc),self.asset])

    def test_wrong_owner(self):
        with self.assertRaises(ValueError):
            u.main(self.m, True, self.getter(1))

    def test_hash(self):
        with self.assertRaises(ValueError):
            u.assemble(self.asset+b"x", self.v, self.doc["sha256"], self.folder, self.folder/"app.zip")

    def test_private_data(self):
        path = self.folder/"app.zip"
        with zipfile.ZipFile(io.BytesIO(self.asset)) as src:
            self.assertEqual(sorted(src.namelist()),sorted(u.CODE))
        u.assemble(self.asset,self.v,self.doc["sha256"],self.folder,path)
        with zipfile.ZipFile(path) as z:
            for f in u.DATA:
                self.assertEqual(z.read("app/"+f),b"private-local-data")

    def test_busy(self):
        self.m.active.return_value=True
        get=self.getter()
        u.main(self.m,True,get)
        get.assert_not_called()

    @patch("updater.subprocess.run")
    def test_no_repeat(self, run):
        self.m.version.return_value=tuple(map(int,self.v.split(".")))
        u.main(self.m,True,self.getter())
        self.m.version.return_value=(10,0,0)
        u.main(self.m,True,self.getter())
        run.assert_not_called()

    @patch("updater.subprocess.run")
    def test_check_and_fail(self, run):
        u.main(self.m,False,self.getter())
        run.assert_not_called()
        run.return_value.returncode=1
        self.assertEqual(u.main(self.m,True,self.getter()),1)
        self.assertEqual(run.call_count,1)

    @patch("updater.subprocess.run")
    def test_pilot_only(self, run):
        run.return_value.returncode=0
        u.main(self.m,True,self.getter())
        self.assertEqual([call.args[0][3] for call in run.call_args_list],["update","pilot"])
