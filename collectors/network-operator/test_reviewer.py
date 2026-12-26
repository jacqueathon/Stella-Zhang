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

    def test_regurgitation(self):
        # The two drafts Jordan marked as regurgitation on 26 December 2026, and one he accepted.
        event=dict(title='Forecast',description='',sessions=['Medical Debt and Affordability: Paths Forward'],speakers=[dict(name='Neale Mahoney')])
        ctx=dict(focus='healthcare',skill='data',speaker=0)
        repeated=dict(evidence='Medical Debt and Affordability',question='What data will you present on medical debt and affordability?',
            note="You can use Neale's insights to inform your approach to medical debt issues.",
            intro="I'm interested in the data-driven approach to understanding medical debt and affordability.",
            prep='Review recent studies on medical debt and affordability before the session.',
            follow='Ask Neale about the key data points he will discuss in his presentation.')
        self.assertEqual(r.echoes(repeated),['medical debt'])
        self.assertEqual(r.check(event,ctx,repeated)[0],'review')
        self.assertEqual(r.echoes(dict(repeated,prep='Read one public summary of health costs.')),[])

    def test_claimed_coverage(self):
        event,ctx=dict(title='Business model exercises',sessions=[]),dict(skill='marketing')
        self.assertTrue(r.claims_cover(event,ctx,dict(follow='Ask the organiser for examples of marketing strategies discussed in the workshop.')))
        self.assertTrue(r.claims_cover(event,ctx,dict(follow='Ask the organiser how to stand out during the marketing sessions.')))
        self.assertTrue(r.claims_cover(event,ctx,dict(question='How does the panel address marketing strategies during a crisis?')))
        self.assertFalse(r.claims_cover(event,ctx,dict(question='How can marketing shape the business model exercises?')))
        self.assertFalse(r.claims_cover(dict(event,title='Marketing day'),ctx,dict(follow='Ask about marketing ideas discussed.')))
        self.assertFalse(r.claims_cover(event,dict(skill='general'),dict(follow='Ask what general advice was shared.')))

    def test_older_reviewer_only_for_unclear_shared_drafts(self):
        yes=dict.fromkeys(('grounded','specific_benefit','audience_fit','no_invented_details'),True)
        unsure=dict(SHARED,question='Which recyclable materials help cut shipping waste for florists?')
        self.request.return_value=dict(response=json.dumps(yes))
        self.assertIsNone(r.check(EVENT,None,unsure))
        self.request.return_value=dict(response=json.dumps(dict(yes,grounded=False)))
        self.assertEqual(r.check(EVENT,None,unsure)[0],'review')
        self.assertEqual(self.request.call_count,2)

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
