import json
from unittest import TestCase
from unittest.mock import patch
import reviewer_lab as lab


class Tests(TestCase):
    def test_cases_are_well_formed(self):
        rows=list(lab.cases())
        self.assertEqual((len(rows),sum(1 for r in rows if r[4])),(65,49))
        for pid,event,ctx,d,error in rows:
            sources=[event['title'],event['description'],*event['sessions']]
            self.assertTrue(any(d['evidence'] in s for s in sources),(pid,error))
            self.assertTrue(all(4<=len(v)<=135 for v in d.values()),(pid,error))
            self.assertTrue(d['question'].endswith('?'))

    def test_sound_drafts_pass_the_rules(self):
        for pid,event,ctx,d,error in lab.cases():
            if not error:
                lab.t.quality.check(event,ctx,d)
                self.assertIsNone(lab.t.audit(event,ctx,d),(pid,bool(ctx)))

    @patch.object(lab.t.pilot,'request')
    def test_verdicts(self,request):
        _,event,ctx,d,_=next(r for r in lab.cases() if r[2])
        ok=dict(unsupported=[],assumes_history=False,evidence_supports_question=True,question_uses_skill=True,
                contacts_right_person=True,omits_ticket_limit=False)
        def reply(x): request.return_value=dict(response=json.dumps(x))
        reply(ok); self.assertTrue(lab.checklist(event,ctx,d))
        for change in (dict(unsupported=['patents']),dict(assumes_history=True),dict(question_uses_skill=False),dict(unsupported=None)):
            reply(dict(ok,**change)); self.assertFalse(lab.checklist(event,ctx,d))
        q=dict(ok,subjects=[dict(field='note',subject='model',quote='Business model exercises')])
        reply(q); self.assertTrue(lab.quotes(event,ctx,d))
        reply(dict(q,subjects=[dict(field='intro',subject='skill',quote='MEMBER')])); self.assertTrue(lab.quotes(event,ctx,d))
        for subjects in ([],[dict(quote='patent filing')],[dict(quote='')],['x']):
            reply(dict(q,subjects=subjects)); self.assertFalse(lab.quotes(event,ctx,d))

    @patch.object(lab.t.pilot,'request',return_value=dict(response='not json'))
    def test_malformed_counts_as_rejection(self,request):
        rows=list(lab.cases())[:2]
        for name in lab.REVIEWERS:
            self.assertEqual([(r['accepted'],r['broken']) for r in lab.score(name,rows)],[(False,True)]*2)

    def test_fresh_cases(self):
        rows=list(lab.fresh_cases.cases())
        self.assertEqual((len(rows),sum(1 for r in rows if r[4])),(60,36))
        for pid,event,ctx,d,error in rows:
            sources=[event['title'],event['description'],*event['sessions']]
            self.assertTrue(any(d['evidence'] in s for s in sources),(pid,error))
            self.assertTrue(all(4<=len(v)<=135 for v in d.values()),(pid,error))
            if not error:
                lab.t.quality.check(event,ctx,d)
                self.assertIsNone(lab.t.audit(event,ctx,d),(pid,d))

    def test_hybrid_routes_by_draft_type(self):
        with patch.object(lab,'current',return_value='c'),patch.object(lab,'checklist',return_value='k'):
            self.assertEqual((lab.hybrid({},None,{}),lab.hybrid({},{'skill':'data'},{})),('c','k'))
