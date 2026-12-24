import json
import time
import unittest
from unittest.mock import patch
import evaluate as lab

task=dict(case_id='shared',event=lab.nightly.SAMPLE,context=None)
answer=dict(note='Use retention research to plan customer interviews.',question='How can retention research guide interviews?',evidence='Retention research')
yes=dict.fromkeys(lab.MARKS,True)
def replies(*rows):
    return [dict(response=json.dumps(x)) for x in rows]


class Tests(unittest.TestCase):
    @patch.object(lab.pilot,'request')
    def test_rejection(self,req):
        req.side_effect=replies(answer,dict(yes,grounded=False))*3
        result=lab.evaluate(task,'control')
        self.assertEqual(result['outcome'],'rejected')
        self.assertFalse(result['marks']['grounded'])
        self.assertEqual(result['attempts'],3)
        self.assertIs(lab.pilot.request,req)

    @patch.object(lab.pilot,'request')
    def test_retry(self,req):
        req.side_effect=replies({},answer,yes)
        result=lab.evaluate(task,'topic')
        self.assertEqual(result['outcome'],'passed')
        self.assertEqual(result['attempts'],2)
        self.assertTrue(all(c.args[0]==lab.LOCAL for c in req.call_args_list))

    @patch.object(lab.pilot,'request')
    def test_rules(self,req):
        req.side_effect=replies(dict(answer,note='Useful event.'))*3
        result=lab.evaluate(task,'control')
        self.assertEqual(result['outcome'],'withheld')
        self.assertNotIn('marks',result)
        req.side_effect=replies({'private':'unexpected'})*3
        self.assertNotIn('draft',lab.evaluate(task,'control'))

    @patch.object(lab.pilot,'request',side_effect=TimeoutError)
    def test_error(self,req):
        self.assertEqual(lab.evaluate(task,'topic')['outcome'],'error')

    def test_decision(self):
        control=dict(assigned=16,missing=0,passed=10,dataset='a',model='m',errors=0,false_approvals=0)
        better=dict(control,passed=11)
        self.assertIn('human review',lab.decision(control,better))
        for change in [dict(missing=1),dict(dataset='b'),dict(errors=1),dict(passed=9),dict(false_approvals=1)]:
            self.assertIn('Keep control',lab.decision(control,dict(better,**change)))

    @patch.object(lab,'evaluate',return_value={'case':'shared','outcome':'withheld'})
    def test_resume(self,generate):
        saved=[]
        def call(op,**p):
            if op=='start':
                return {'pending':[] if saved else [task]}
            if op=='record':
                saved.append(p)
            return {'missing':0}
        for i in range(2):
            lab.batch('test','date','control',time.monotonic()+10,call)
        self.assertEqual(len(saved),1)

    @patch.object(lab,'credential',return_value='fake')
    @patch.object(lab.Path,'read_text',return_value='sb_publishable_fake')
    @patch.object(lab.pilot,'request',return_value={'state':'locked'})
    def test_locked(self,send,key,credential):
        self.assertRaises(PermissionError,lab.rpc,'status')
        self.assertEqual(send.call_args.args[0],'https://tntnzmocmlvrbyhvltiz.supabase.co/rest/v1/rpc/lab_eval')
