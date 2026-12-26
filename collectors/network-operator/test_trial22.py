import json
from unittest import TestCase
from unittest.mock import patch,Mock
import trial22 as t


def cases():
    raw=(t.HERE.parent/'network-lab'/'fixture.sql').read_text(encoding='utf8')
    for row in json.loads(raw.split('$events$')[1]):
        for ctx in (None,row['ctx']):
            yield dict(event=row['event'],context=ctx,ticket='fake')


def examples():
    for topic in ('retention','logistics','planning','budgeting','sourcing','marketing','analytics','testing'):
        event=dict(title=topic+' methods',description='All-Access workshop',
                   sessions=[topic+' research'],speakers=[dict(name='Alex Example',session=topic+' research')])
        base=dict(note=f'You can use {topic} research to choose which methods to compare.',
                  question=f'How can data inform {topic} research?',evidence=topic+' research')
        yield event,None,base,None
        personal=dict(base,intro='I am interested in marketing data.',prep='Compare research methods.',
                      follow='Ask Alex about research methods.')
        yield event,t.nightly.CONTEXT,personal,None
        yield event,None,dict(base,note=base['note']+' Consider patient care.'),'topic'
        yield event,None,dict(base,evidence='Keynote'),'evidence'
        yield event,t.nightly.CONTEXT,dict(personal,question=f'How can we use {topic} research?'),'skill'
        yield event,None,dict(base,note='Compare workshop methods before deciding.'),'restriction'


class Tests(TestCase):
    def test_48_rule_controls(self):
        rows=list(examples())
        self.assertEqual(len(rows),48)
        for event,ctx,d,expected in rows:
            self.assertEqual(t.audit(event,ctx,d),expected)

    def test_split_topic_phrase(self):
        events={c['event']['id']:c['event'] for c in cases()}
        five,four=events['sznvc-workshop-5-2027'],events['sznvc-workshop-4-2027']
        d=dict(note='Attendees can decide which credible data sources to use for validating their startup idea.',
               question='Which library databases will be most useful for your market research?',
               evidence='validate a startup idea with market and industry research')
        self.assertIsNone(t.audit(five,None,d))
        d=dict(note='Attendees can decide to focus on market research during business model exercises.',
               question='What market research techniques will be covered in the business model exercises?',
               evidence='business model exercises')
        self.assertEqual(t.audit(four,None,d),'topic')
        health=events['uci-health-care-forecast-2027']
        self.assertEqual(t.audit(health,None,dict(note='Compare patient care options.',
            question='How does medical debt affect patient care?',evidence='medical debt')),'topic')

    def test_hints_name_the_problem(self):
        e,c,d,_=list(examples())[1]
        self.assertIn('"trends"',t.screen(e,c,dict(d,prep='Read about trends.'))[1])
        self.assertIn('"data"',t.screen(e,c,dict(d,question='How can we use retention research?'))[1])

    def test_plural_and_general_skill(self):
        event=dict(title='Fair',description='',sessions=['Employers discuss internships'],speakers=[])
        d=dict(note='You can use the fair to choose.',question='Which employer offers an internship?',
               evidence='Employers discuss internships',follow='Ask the organiser.')
        self.assertIsNone(t.audit(event,dict(skill='general',speaker=-1),d))
        self.assertEqual(t.audit(event,dict(skill='data',speaker=-1),d),'skill')

    def test_actual_baseline_failures(self):
        e,c,d,_=list(examples())[1]
        self.assertEqual(t.audit(e,c,dict(d,follow='Share insights with the team.')),'assumption')
        self.assertEqual(t.audit(e,c,dict(d,follow='Send the organiser a message.')),'follow')
        self.assertEqual(t.audit(e,c,dict(d,evidence='methods')),'evidence')
        self.assertEqual(t.audit(e,c,dict(d,note='Attendees can decide.')),'skill')

    @patch.object(t.pilot,'request')
    def test_model_boolean(self,request):
        for raw,expected in [('{"accept":true}',True),('{"accept":1}',False),('{"accept":false}',False)]:
            request.return_value=dict(response=raw)
            self.assertIs(t.independent('other',{},None,{}),expected)

    @patch.object(t.quality,'review')
    @patch.object(t,'independent',return_value=False)
    @patch.object(t.nightly,'generate')
    def test_reviewer_veto(self,gen,review,older):
        e,c,d,_=next(examples())
        gen.return_value=d
        self.assertEqual(t.make(dict(event=e,context=c),'other'),(None,3,['review']*3))

    @patch.object(t.quality,'review')
    @patch.object(t.nightly,'generate')
    def test_retry(self,gen,older):
        e,c,d,_=next(examples())
        gen.side_effect=[dict(d,evidence='Keynote'),d]
        self.assertEqual(t.make(dict(event=e,context=c),None),(d,2,['evidence']))
        self.assertIn('Correct the previous error',gen.call_args.args[-1])
        self.assertIs(gen.call_args.kwargs['review'],False)

    @patch.object(t,'make',return_value=({'note':'test'},2,['skill']))
    def test_16_cases(self,make):
        pending=list(cases())
        self.assertEqual(len(pending),16)
        reports=[]
        def rpc(action,**data):
            if action=='claim':
                return pending.pop()
            self.assertEqual(action,'submit')
            reports.append(data)
            return dict(state='recorded')
        self.assertEqual(t.run(rpc,'a'*64,None),0)
        self.assertEqual(len(reports),16)
        self.assertEqual(reports[0]['metrics']['reasons'],['skill'])

    def test_locked(self):
        call=Mock(return_value={'state':'locked'})
        self.assertEqual(t.run(call,'d'*64,None),2)
        call.assert_called_once_with('claim')

    @patch.object(t,'make',return_value=(None,1,['runtime']))
    def test_no_false_success(self,make):
        call=Mock(side_effect=[next(cases()),{'state':'locked'}])
        with self.assertRaises(RuntimeError):
            t.run(call,'d'*64,None)
        self.assertEqual(call.call_args.args[0],'fail')
        self.assertNotIn('result',call.call_args.kwargs)
