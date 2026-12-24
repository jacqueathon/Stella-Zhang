import unittest, json, hashlib
from unittest.mock import Mock, patch
import pilot

class PilotTest(unittest.TestCase):
    def setUp(self):
        self.kind,self.inp,self.label=pilot.FIXTURES[0]
        self.good={"signals":[{"label":"data","quote":"data analytics"}],"questions":["What tools are used?"],"uncertainties":[]}
    def test_valid(self):
        self.assertEqual(pilot.check_source(self.kind,self.inp),self.inp)
        self.assertEqual(pilot.validate(self.kind,self.inp,self.good),self.good)
    def test_no_invention(self):
        self.good["signals"][0]["quote"]="invention"
        with self.assertRaises(ValueError): pilot.validate(self.kind,self.inp,self.good)
    def test_unknown_label(self):
        self.good["signals"][0]["label"]="unknown"
        with self.assertRaises(ValueError): pilot.validate(self.kind,self.inp,self.good)
    def test_private_fields(self):
        with self.assertRaises(ValueError): pilot.check_source(self.kind,{**self.inp,"resume":"private"})
        with self.assertRaises(ValueError): pilot.check_source(self.kind,{**self.inp,"source_excerpt":"name@example.com"})
    def test_url(self):
        for url in ("http://ics.uci.edu/test","https://ics.uci.edu.evil.com/test","https://ics.uci.edu/test?token=a","https://ics.uci.edu@evil.com/test"):
            with self.assertRaises(ValueError): pilot.check_source(self.kind,{**self.inp,"source_url":url})
    def test_artifact(self):
        row={"event_id":"evt-"+"a"*24,"title":self.inp["title"],"start":"2026-12-25","venue":"","source_url":self.inp["source_url"],"organiser":"","source_excerpt":self.inp["source_excerpt"]}
        h=hashlib.sha256(json.dumps(row,sort_keys=True,ensure_ascii=False).encode()).hexdigest()
        row.update(input_hash=h,collected_at="synthetic")
        self.assertEqual(pilot.event_input(row)["source_id"],row["event_id"])
        row["title"]="altered"
        with self.assertRaises(ValueError): pilot.event_input(row)
    def test_article_questions(self):
        kind,inp,_=pilot.FIXTURES[1]
        with self.assertRaises(ValueError): pilot.validate(kind,inp,{"signals":[],"questions":["Why?"],"uncertainties":[]})
    def test_work_finish(self):
        c=Mock(); c.rpc.side_effect=[{"id":1,"kind":self.kind,"input":self.inp,"model":"a","stage":"primary","lease_token":"t"},{"status":"waiting_for_verification"}]
        self.assertTrue(pilot.work_once(c,"a","b",lambda *_:(self.good,42)))
        self.assertEqual(c.rpc.call_args.args[0],"finish")
        self.assertEqual(c.rpc.call_args.args[1]["lease_token"],"t")
    def test_work_failure(self):
        c=Mock(); c.rpc.side_effect=[{"id":1,"kind":self.kind,"input":self.inp,"model":"a","stage":"primary","lease_token":"t"},{}]
        self.assertTrue(pilot.work_once(c,"a","b",lambda *_:({"bad":1},42)))
        self.assertEqual(c.rpc.call_args.args[0],"fail")
    def test_idle(self):
        c=Mock();c.rpc.return_value=None
        self.assertFalse(pilot.work_once(c,"a","b"))
        self.assertEqual(c.rpc.call_count,1)
    def test_key_reject(self):
        with self.assertRaises(ValueError): pilot.Client("sb_secret_example","example","example")
    @patch("pilot.installed",return_value="fake-digest")
    @patch("pilot.infer",return_value=({"signals":[],"questions":[],"uncertainties":[]},100))
    def test_benchmark(self,*_):
        out=pilot.benchmark(["model"],1)[0]
        self.assertEqual(out["trials"],2);self.assertEqual(out["median_ms"],100)
        self.assertEqual(out["expected_label_matches"],0)

if __name__=="__main__": unittest.main()
