import json
import unittest
from unittest.mock import Mock, patch
import nightly as n


class Tests(unittest.TestCase):
    @patch('sys.argv',['nightly.py','--smoke'])
    @patch('builtins.print')
    @patch.object(n.pilot,'installed')
    @patch.object(n,'draft',side_effect=[ValueError(),{'note':'Reviewed'}])
    def test_smoke_continues_but_fails_if_shared_rejected(self,draft,installed,output):
        self.assertEqual(n.main(),1)
        self.assertEqual([call.args[1] for call in draft.call_args_list],[None,n.CONTEXT])
        output.assert_any_call('Personalised','PASSED including AI review')


    @patch.object(n.pilot,'request')
    def test_smoke(self, send):
        raw = dict(note='Use retention research to choose customer interview topics.',question='How can retention research guide interviews?',evidence='Retention research')
        verdict=dict(grounded=True,specific_benefit=True,audience_fit=True,no_invented_details=True)
        for ctx in (None,n.CONTEXT):
            if ctx:
                raw.update(intro='Good morning',prep='Read up',follow='Send thanks')
            send.side_effect=[{'response':json.dumps(x)} for x in (raw,dict(verdict,grounded=False),raw,verdict)]
            self.assertEqual(n.draft(n.SAMPLE,ctx),raw)
            self.assertEqual(send.call_args.args[0],'http://127.0.0.1:11434/api/generate')
        self.assertEqual(send.call_count,8)

    @patch.object(n.pilot,'request')
    def test_bad_questions(self,send):
        for question in ['What about customer satisfaction in your role?', 'What about retention in your role?']:
            send.return_value=dict(response=json.dumps(dict(note='Use retention research to plan interviews.',question=question,evidence='Retention research')))
            self.assertRaises(ValueError,n.draft,n.SAMPLE,None)
        self.assertEqual(send.call_count,6)

    @patch.object(n.pilot,'request')
    def test_generic(self,send):
        send.return_value=dict(response=json.dumps(dict(note='This event is useful.',question='How can retention research guide interviews?',evidence='Retention research')))
        self.assertRaises(ValueError,n.draft,n.SAMPLE,None)

    def test_plan_gives_each_field_its_own_topic(self):
        event=dict(title='City Forum 2027',description='Talks on rent levels, planning permits and community land trusts. A virtual ticket is offered.',
                   sessions=['Talk: rent levels in growing cities','Discussion: community land trusts'],speakers=[dict(name='Ana Li',session='Rent levels in growing cities')])
        for attempt in range(3):
            main,prepare,follow=n.plan(event,dict(speaker=-1),attempt)
            self.assertFalse(n.stems(main)&n.stems(prepare))
            self.assertFalse(n.stems(prepare)&n.stems(follow))
            self.assertNotIn('ticket',main+prepare+follow)
            main,prepare,follow=n.plan(event,dict(speaker=0),attempt)
            self.assertTrue(n.stems(main)&{'rent','level'})
            self.assertEqual(follow,main)
        self.assertEqual(n.plan(dict(title='Tiny event',description='',sessions=[],speakers=[]),None,2),('Tiny event','','Tiny event'))

    def test_evidence_uses_programme_wording(self):
        event=dict(title='Fair',description='Visitors’ guide: Zero Trust, data protection.',sessions=['Lunch','Talk: Fixing Big Systems'])
        self.assertEqual(n.exact(event,'"zero trust."'),'Zero Trust')
        self.assertEqual(n.exact(event,"visitors' guide"),'Visitors’ guide')
        self.assertEqual(n.exact(event,'zero doubt'),'zero doubt')
        options=n.phrases(event)
        self.assertIn('Fixing Big Systems',options)
        self.assertNotIn('Lunch',options)
        self.assertTrue(all(any(o in s for s in [event['description'],*event['sessions']]) for o in options))

    @patch.object(n.pilot,'request',side_effect=TimeoutError)
    def test_schema_requires_every_field_and_listed_evidence(self,send):
        for ctx,count in ((None,3),(n.CONTEXT,6)):
            self.assertRaises(TimeoutError,n.generate,n.SAMPLE,ctx,0,'')
            schema=send.call_args.args[1]['format']
            self.assertEqual((len(schema['required']),set(schema['required'])),(count,set(schema['properties'])))
            self.assertEqual(schema['properties']['evidence']['enum'],[n.plan(n.SAMPLE,ctx,0)[0]])
        self.assertNotIn('Product discovery seminar',n.phrases(n.SAMPLE,about='Retention research'))
        ticketed=dict(n.SAMPLE,sessions=['Strategy workshops (All-Access tickets)','Creator tracks and AI tools'])
        self.assertFalse([p for p in n.phrases(ticketed) if 'workshop' in p.lower()])

    @patch.object(n.pilot,'request',side_effect=TimeoutError)
    def test_instructions_match_the_rules(self,send):
        def prompt(ctx):
            self.assertRaises(TimeoutError,n.generate,n.SAMPLE,ctx,0,'')
            return send.call_args.args[1]['prompt'].split('Field instructions:')[1].split('\nInput')[0]
        personal=prompt(n.CONTEXT)
        for text in ('"You can use"','exact word "data"','"Ask Alex"','"I\'m interested in"'):
            self.assertIn(text,personal)
        self.assertNotIn('what attendees',personal)
        self.assertNotIn('exact word',prompt(dict(n.CONTEXT,skill='general')))
        self.assertIn('Ask the organiser',prompt(dict(n.CONTEXT,speaker=-1)))
        self.assertIn('attendees can decide',prompt(None))

    def test_disabled(self):
        client=Mock()
        client.call.return_value={'state':'off'}
        self.assertFalse(n.run_one(client))
        client.call.assert_called_once_with('claim')

    @patch.object(n,'draft',side_effect=ValueError)
    def test_bad_result(self, model):
        client=Mock()
        client.call.return_value=dict(ticket='example',event=n.SAMPLE,context=None)
        self.assertTrue(n.run_one(client))
        client.call.assert_called_with('fail',ticket='example')

    @patch.object(n,'draft',return_value={'note':'Reviewed'})
    def test_isolated_submission(self, model):
        client=Mock()
        client.call.return_value=dict(ticket='example',event=n.SAMPLE,context=n.CONTEXT)
        self.assertTrue(n.run_one(client))
        client.call.assert_called_with('submit',ticket='example',result={'note':'Reviewed'})

    def test_locked(self):
        client=Mock()
        client.call.return_value={'state':'locked'}
        self.assertRaises(RuntimeError,n.run_one,client)
        client.call.assert_called_once_with('claim')
