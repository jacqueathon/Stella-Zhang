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
    def test_copied_note_repaired_in_every_variant(self,req):
        for variant in lab.PROMPTS:
            for ctx in (None, lab.nightly.CONTEXT):
                valid=dict(answer,note='Use retention research to decide which customer interviews to conduct first.')
                if ctx:
                    valid.update(note='You can use retention research to decide which customer interviews to conduct first.',
                                 question='How can data from retention research guide interviews?',intro='I enjoy marketing data.',
                                 prep='Prepare interview questions.',follow='Ask Alex about retention research.')
                req.reset_mock()
                req.side_effect=replies(dict(valid,note='Explain the fit'),dict(valid,note='Retention research'),valid,
                                          dict(unsupported=[],assumes_history=False))
                result=lab.evaluate(dict(task,context=ctx),variant)
                self.assertEqual(result['outcome'],'passed')
                prompts=[c.args[1]['prompt'] for c in req.call_args_list]
                self.assertNotIn('Explain the fit',prompts[0])
                self.assertIn('10 to 18 words',prompts[0])
                self.assertIn('satisfaction unless explicitly listed',prompts[0])
                self.assertIn('topic words in note',prompts[1])
                self.assertIn('four distinct meaningful words',prompts[2].split('Field instructions')[0])
                self.assertEqual(len(prompts),4 if ctx else 3)


    @patch.object(lab.pilot,'request')
    def test_rejection(self,req):
        # One unfamiliar word in a shared draft is the only case that asks the older reviewer.
        unsure=dict(answer,question='How can retention research guide pricing interviews?')
        req.side_effect=replies(unsure,dict(yes,grounded=False))*3
        result=lab.evaluate(task,'control')
        self.assertEqual(result['outcome'],'withheld')
        self.assertIn('Checker review',result['reason'])
        self.assertNotIn('marks',result)
        self.assertEqual(result['attempts'],3)
        self.assertIs(lab.pilot.request,req)

    @patch.object(lab.pilot,'request')
    def test_retry(self,req):
        req.side_effect=replies({},answer)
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

    @patch.object(lab.pilot,'request')
    def test_checker_withholds_with_a_reason_the_database_accepts(self,req):
        wrong=dict(answer,question='How can retention research guide aircraft seating?')
        req.side_effect=replies(wrong)*3
        result=lab.evaluate(task,'control')
        self.assertEqual((result['outcome'],result['attempts']),('withheld',3))
        self.assertIn('aircraft, seating',result['reason'])
        self.assertLessEqual(len(result['reason']),240)
        self.assertEqual(result['draft'],wrong)
        self.assertNotIn('marks',result)
        self.assertIn('aircraft, seating',req.call_args_list[1].args[1]['prompt'])

    @patch.object(lab.pilot,'request',side_effect=TimeoutError)
    def test_error(self,req):
        self.assertEqual(lab.evaluate(task,'topic')['outcome'],'error')

    def test_decision(self):
        control=dict(assigned=16,missing=0,passed=10,dataset='a',model='m',errors=0,false_approvals=0)
        better=dict(control,passed=13)
        self.assertIn('human review',lab.decision(control,better))
        self.assertIn('Keep control',lab.decision(control,dict(better,passed=12)))
        self.assertEqual({lab.candidate({},day) for day in range(3)},{'topic','audience','concise'})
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
