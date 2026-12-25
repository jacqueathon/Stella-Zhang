import json
from unittest import TestCase
from unittest.mock import patch
import fresh_cases
import reviewer as r
import trial22 as t

EVENT,CTX,DRAFT=next((e,c,d) for _,e,c,d,error in fresh_cases.cases() if c and not error)
SHARED=next(d for _,e,c,d,error in fresh_cases.cases() if not c and not error)


def reply(**x):
    return dict(response=json.dumps(dict(dict(unsupported=[],assumes_history=False),**x)))


class Tests(TestCase):
    def setUp(self):
        p=patch.object(r.pilot,'request',return_value=reply())
        self.request=p.start()
        self.addCleanup(p.stop)

    def test_sound(self):
        self.assertIsNone(r.check(EVENT,None,SHARED))
        self.request.assert_not_called()
        self.assertIsNone(r.check(EVENT,CTX,DRAFT))

    def test_reasons_are_known_and_named(self):
        for change,reason,word in ((dict(question='How can data help with aircraft seating?'),'topic','aircraft'),
                                   (dict(follow='Thank Priya for her talk on tax law.'),'topic','tax'),
                                   (dict(intro='I manage a kitchen and like data.'),'assumption','interest'),
                                   (dict(follow='Ask Priya about Owen Pryce.'),'topic','owen'),
                                   (dict(follow='Ask Priya to thank Owen.'),'follow','Owen')):
            got=r.check(EVENT,CTX,dict(DRAFT,**change))
            self.assertEqual(got[0],reason,change)
            self.assertIn(word,got[1])
            self.assertIn(reason,t.RULES)

    def test_model_verdicts(self):
        for answer,expected in ((reply(unsupported=['prep','shipping waste']),None),(reply(unsupported=['patents']),'review'),
                                (reply(assumes_history=True),'assumption'),(reply(assumes_history='no'),'assumption'),
                                (reply(unsupported=[1]),'review'),(reply(unsupported=None),'review'),(dict(response='oops'),'review')):
            self.request.return_value=answer
            got=r.check(EVENT,CTX,DRAFT)
            self.assertEqual(got and got[0],expected)

    def test_make_retries_with_the_named_words(self):
        bad=dict(SHARED,question='Which materials help cutting aircraft seating waste?')
        with patch.object(t.nightly,'generate',side_effect=[bad,SHARED]) as gen:
            self.assertEqual(t.make(dict(event=EVENT,context=None),None),(SHARED,2,['topic']))
        self.assertIn('aircraft, seating',gen.call_args.args[-1])

    def test_timeout_is_a_runtime_failure(self):
        self.request.side_effect=TimeoutError
        with patch.object(t.nightly,'generate',return_value=DRAFT):
            self.assertEqual(t.make(dict(event=EVENT,context=CTX),None),(None,1,['runtime']))
