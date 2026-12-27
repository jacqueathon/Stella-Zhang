import json
import os
from pathlib import Path
import tempfile
import time
import unittest
from unittest.mock import patch
import reports as r


def example():
    return dict(input=dict(employer="Example",examples={"T1":"Analyst"},as_of="2026-12-26",
                  note=dict(fact="An illustrative example",url="https://example.org/"),
                  packet="private",profile="excluded"),
                focus={"title_id":"T1"},state="held",seconds={"draft":9.1},
                draft=dict(hypothesis="A fictional case",proof="A sample",question="What changed?",
                           alternative="A competing explanation",watch="A measurable test"),
                review=dict(grounded=False,specific=True,personal_safe=True,useful=False),
                original=dict(draft={"hypothesis":"First attempt"},review={"specific":False}),
                models={"qwen2.5:14b":"excluded"},logs="excluded",key="excluded")


class Reports(unittest.TestCase):
    def setUp(self):
        folder=tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        base=Path(folder.name)
        cfg=patch.multiple(r,HOME=base/"local",WORK=base/"work")
        cfg.start()
        self.addCleanup(cfg.stop)
        self.batch=r.WORK/"batch-1234567890abcdef"
        self.batch.mkdir(parents=True)
        self.file=self.batch/"results.json"
        self.save([example()])

    def save(self, rows):
        self.file.write_text(json.dumps(rows))
        old=time.time()-90
        os.utime(self.file,(old,old))

    def test_projection(self):
        packet,sha=r.packet(self.batch)
        case=packet["cases"][0]
        self.assertEqual(case["draft"],example()["draft"])
        self.assertEqual(case["original"],example()["original"])
        self.assertNotIn("excluded",json.dumps(packet))
        self.assertNotIn("private",json.dumps(packet))
        self.assertEqual(len(sha),64)

    def test_expanded(self):
        rows=[]
        for i in range(20):
            row=example()
            row["input"]["employer"]="Firm "+str(i)
            if i<18:
                row["state"]="human review"
                row["review"]={k:True for k in row["review"]}
            rows.append(row)
        self.save(rows)
        meta=self.batch/"benchmark.json"
        meta.write_text(json.dumps({"version":"9.3.0","audit":{"grounding":"checked"}}))
        os.utime(meta,(time.time()-50,)*2)
        result=r.packet(self.batch)[0]
        self.assertEqual(len(result["cases"]),20)
        self.assertEqual(result["benchmark"]["version"],"9.3.0")

    def test_incomplete(self):
        self.save([example()|dict(state="pending")])
        with self.assertRaises(ValueError):
            r.packet(self.batch)
        self.file.write_text("[]")
        with self.assertRaises(ValueError):
            r.packet(self.batch)

    def test_sensitive(self):
        for draft in [dict(profile="secret"),dict(proof="a@b.example"),dict(proof="C:\\Users\\Example"),dict(question="sb_secret_x")]:
            self.save([example()|dict(draft=draft)])
            with self.assertRaises(ValueError):
                r.packet(self.batch)

    @patch("reports.load_monitor")
    def test_retry_dedup_and_revision(self,load):
        mod=load.return_value
        mod.protect.return_value=b"fake"
        mod.fetch.side_effect=[OSError(),b'"duplicate"',b'"stored"']
        self.assertEqual(r.scan(True),1)
        self.assertEqual(r.scan(True),0)
        r.scan(True)
        self.assertEqual(mod.fetch.call_count,2)
        self.save([example()|dict(issue="new")])
        r.scan(True)
        self.assertEqual(mod.fetch.call_count,3)
        self.assertEqual(mod.fetch.call_args.args[0],r.ENDPOINT)

    @patch("reports.load_monitor")
    def test_preview(self,load):
        r.scan(False)
        load.assert_not_called()
        self.assertFalse(r.HOME.exists())

    def test_monitor_pin(self):
        with patch.object(r,"MONITOR",self.file):
            with self.assertRaises(ValueError):
                r.load_monitor()

    def test_held_before_draft(self):
        self.save([dict(input={"employer":"Example"},state="held",issue="format")])
        self.assertEqual(r.packet(self.batch)[0]["cases"][0]["issue"],"format")
