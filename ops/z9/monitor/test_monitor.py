import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import monitor as m


class Status(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.base = Path(tmp.name)/"HydraStackZ92"
        self.batch = self.base/"work"/"batch-44cc7c07a9b2ba2a"
        self.batch.mkdir(parents=True)
        self.save("versions.json", {"active":"a"*64})
        app = self.base/"versions"/("a"*64)
        app.mkdir(parents=True)
        (app/"VERSION").write_text("9.2.8")
        self.save("job.json",dict(state="blocked", phase="pilot", attempts=1,reason="private text"))
        self.save("work/last.json",dict(reviewable=1,held=4,review=str(self.batch/"review.html")))
        rows=[dict(state="held",review=dict(grounded=False,specific=i==3,useful=i not in (0,2),personal_safe=True),draft="private text") for i in range(4)]
        self.save(self.batch/"results.json",rows+[dict(state="human review")])

    def save(self, name, value):
        (self.base/name).write_text(json.dumps(value))

    def get(self, url):
        self.assertIn(url,("http://127.0.0.1:11434/api/ps","http://127.0.0.1:11434/api/tags"))
        names=m.MODELS if url.endswith("tags") else m.MODELS[2:]
        return json.dumps(dict(models=[dict(name=n,size_vram=12*1024**3) for n in (*names,"private text")]))

    def test_report(self):
        s=m.snapshot(self.base,self.get)
        self.assertEqual((s["version"],s["state"],s["phase"]),("9.2.8","blocked","pilot"))
        self.assertEqual([s[k] for k in m.FLAGS],[4,3,2,0])
        self.assertEqual((s["installed"],s["loaded"],s["vram_mib"]),(7,4,12288))
        self.assertNotIn("private",json.dumps(s))
        self.assertNotIn("batch-",json.dumps(s))

    def test_missing_review(self):
        self.save(self.batch/"results.json",[{"state":"held"}])
        self.assertIsNone(m.snapshot(self.base,self.get)["grounded"])

    def test_offline(self):
        def fail(url):
            raise OSError()
        s=m.snapshot(self.base,fail)
        self.assertFalse(s["ollama"])
        self.assertIsNone(s["loaded"])
        self.assertEqual(s["last_review"],1)

    def test_untrusted_strings(self):
        self.save("job.json",dict(state="private text",phase="private text",attempts="private text"))
        self.save("work/last.json",dict(review="private text",held=True))
        s=m.snapshot(self.base,self.get)
        self.assertNotIn("private",json.dumps(s))
        self.assertIsNone(s["last_held"])

    def test_destination(self):
        def post(url,data,headers):
            self.assertEqual(url,m.API+"/rest/v1/rpc/z2_heartbeat")
            self.assertNotIn(b"private",data)
            self.assertEqual(set(json.loads(data)),{"p_status","p_token"})
            return b"true"
        self.assertTrue(m.send(m.snapshot(self.base,self.get),"sample","test",post))

    def test_config(self):
        with patch.object(m,"MON",self.base),patch.object(m,"fetch",return_value=(
            'export const projectUrl = "'+m.API+'";\nexport const publicKey = "sb_publishable_demo";').encode()):
            self.assertEqual(m.public_key(),"sb_publishable_demo")
            (self.base/"public.txt").write_text("secret")
            with self.assertRaises(ValueError):
                m.public_key()
