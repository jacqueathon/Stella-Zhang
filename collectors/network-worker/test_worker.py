import hashlib
from datetime import datetime
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
import worker as w

NOW=datetime(2026,12,24,12)
POLICY=dict(challenger='adaptive',digest=None,revision=None)
RAW=(w.HERE/'prompt.json').read_bytes()
PIN=dict(POLICY,revision='a'*40,digest=hashlib.sha256(RAW).hexdigest())
SUMMARY=dict(assigned=16,errors=0,missing=0,withheld=1,rejected=0,passed=15,
             false_approvals=0,model='same',dataset='same')


class WorkerTests(unittest.TestCase):
    def setUp(self):
        folder=TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.addCleanup(setattr,w.lab.nightly,'SEED',71)
        self.enterPatch(w,'HOME',Path(folder.name))
        self.beat=self.enterPatch(w,'beat',return_value=POLICY)
        self.model=self.enterPatch(w.lab.pilot,'installed',return_value='a'*64)
        self.generate=self.enterPatch(w.lab.nightly,'generate',return_value={})
        self.download=self.enterPatch(w,'download',return_value=RAW)
        self.rpc=self.enterPatch(w.lab,'rpc',side_effect=self.server)
        self.started=[]

    def enterPatch(self,obj,name,*args,**kwargs):
        p=patch.object(obj,name,*args,**kwargs)
        self.addCleanup(p.stop)
        return p.start()

    def server(self,op,**data):
        if op=='start':
            self.started.append(data['run'])
            self.assertLessEqual(len(data['run']),64)
            return dict(pending=[])
        self.assertEqual(op,'summary')
        return SUMMARY

    def test_locked(self):
        self.beat.side_effect=PermissionError
        with self.assertRaises(PermissionError):
            w.tick(NOW)
        self.model.assert_not_called()
        self.rpc.assert_not_called()

    def test_revoke_before_first_case(self):
        self.beat.side_effect=[POLICY,PermissionError]
        with self.assertRaises(PermissionError):
            w.tick(NOW)
        self.rpc.assert_not_called()

    def test_daily_recovery_and_no_repeat(self):
        self.assertEqual(w.tick(NOW),0)
        self.assertEqual(w.tick(NOW),0)
        self.assertEqual(len(self.started),2)
        self.assertIn('v2_topic',self.started[1])
        self.assertEqual(self.generate.call_count,2)
        self.assertTrue(w.read('20261224.json'))
        self.assertEqual(w.tick(datetime(2026,12,25,1)),0)
        self.assertEqual(len(self.started),2)
        w.tick(datetime(2026,12,25,2))
        self.assertEqual(len(self.started),4)

    def test_seeds_differ_by_day_but_not_between_batches(self):
        used={}
        def server(op,**data):
            if op=='start':
                used.setdefault(data['run'][:8],[]).append(w.lab.nightly.SEED)
            return self.server(op,**data)
        self.rpc.side_effect=server
        smoke=[]
        self.generate.side_effect=lambda *a,**k: smoke.append(w.lab.nightly.SEED) or {}
        for day in (24,25):
            w.tick(datetime(2026,12,day,9))
        first,second=used['20261224'],used['20261225']
        self.assertEqual((len(set(first)),len(set(second))),(1,1))
        self.assertGreaterEqual(abs(first[0]-second[0]),3)
        self.assertEqual(set(smoke),{71})

    def test_quiet_retries_then_stops(self):
        naps=[]
        outcomes=iter([OSError('private detail'),0])
        def run(now):
            result=next(outcomes)
            if isinstance(result,Exception):
                raise result
            print('worked')
            return result
        self.assertEqual(w.quiet(run,naps.append),0)
        self.assertEqual(naps,[600])
        log=(w.HOME/'latest.log').read_text(encoding='utf8')
        self.assertIn('failed OSError',log)
        self.assertIn('worked',log)
        self.assertNotIn('private detail',log)
        def broken(now):
            raise ValueError
        naps.clear()
        self.assertEqual((w.quiet(broken,naps.append),naps),(1,[600,600]))
        def locked(now):
            raise PermissionError
        naps.clear()
        self.assertEqual((w.quiet(locked,naps.append),naps),(1,[]))

    def test_resume_identical_run(self):
        self.rpc.side_effect=[dict(pending=[]),OSError()]
        with self.assertRaises(OSError):
            w.tick(NOW)
        first=self.rpc.call_args_list[0].kwargs['run']
        self.rpc.side_effect=self.server
        w.tick(NOW)
        self.assertEqual(first,self.started[0])

    def test_untrusted_release(self):
        self.beat.return_value=PIN
        self.download.return_value=b'{}'
        self.assertEqual(w.tick(NOW),2)
        self.assertEqual(w.read('state.json')['release'],'bundled')
        self.assertEqual(self.generate.call_count,2)

    def test_verified_and_cached(self):
        self.beat.return_value=PIN
        self.assertEqual(w.tick(NOW),0)
        self.assertEqual(w.read('state.json')['release'],PIN['digest'])
        self.assertIn('practical decision',self.generate.call_args.args[-1])
        w.tick(datetime(2026,12,25,3))
        self.download.assert_called_once()

    def test_invalid_schema(self):
        for raw in [b'{"command":"whoami"}',b'[]',b'x'*2049]:
            with self.assertRaises(ValueError):
                w.decode(raw,hashlib.sha256(raw).hexdigest())

    def test_smoke_rollback(self):
        self.beat.return_value=PIN
        self.generate.side_effect=[ValueError()]*3+[{}, {}, {}]
        self.assertEqual(w.tick(NOW),2)
        self.assertEqual(self.generate.call_count,6)
        self.assertEqual(self.generate.call_args.args[-1],'')
        self.assertEqual(w.read('active.json'),{})

    def test_no_passing_prompt_no_batch(self):
        self.generate.side_effect=ValueError()
        for _ in range(3):
            with self.assertRaises(ValueError):
                w.tick(NOW)
        w.tick(NOW)
        self.assertEqual(self.generate.call_count,18)
        self.rpc.assert_not_called()

    def test_incomplete_control(self):
        self.rpc.side_effect=[dict(pending=[]),dict(SUMMARY,missing=1)]
        with self.assertRaises(RuntimeError):
            w.tick(NOW)
        self.assertEqual(self.rpc.call_count,2)
        self.assertFalse(w.read('state.json').get('done'))

    def test_local_benchmark_never_calls_cloud(self):
        with patch.object(w.lab,'evaluate',return_value=dict(outcome='passed',attempts=1)) as judge:
            self.assertEqual(w.offline(),0)
            self.assertEqual(judge.call_count,16)
            self.assertEqual(sum(bool(c.args[0]['context']) for c in judge.call_args_list),8)
        self.rpc.assert_not_called()
        self.beat.assert_not_called()

    def test_full_day(self):
        records=[]
        def server(op,**data):
            if op=='start':
                return dict(pending=w.samples())
            if op=='record':
                records.append((data['run'],data['case']))
                return dict(state='recorded')
            return SUMMARY
        self.rpc.side_effect=server
        with patch.object(w.lab,'evaluate',side_effect=lambda task,v: {'case':task['case_id'],'outcome':'passed'}):
            self.assertEqual(w.tick(NOW),0)
            self.assertEqual(w.tick(NOW),0)
        self.assertEqual(len(records),32)
        self.assertEqual(len(set(records)),32)
