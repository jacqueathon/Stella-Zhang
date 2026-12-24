from unittest import TestCase
from unittest.mock import Mock,patch
import members

job=dict(event={'title':'Event'},context={'skill':'data'},ticket='single-use')
draft={'note':'Test draft'}


class MemberTests(TestCase):
    def test_idle(self):
        call=Mock(return_value={'state':'idle'})
        self.assertEqual(members.process(call,None),'idle')
        call.assert_called_once_with('claim')

    @patch.object(members.t,'make',return_value=(draft,1,[]))
    def test_review(self,make):
        for approval in (True,False):
            call=Mock(side_effect=[job,dict(state='recorded')])
            reviewer=Mock(return_value=approval)
            self.assertEqual(members.process(call,reviewer),'delivered' if approval else 'withheld')
            reviewer.assert_called_once_with(job['event'],job['context'],draft)
            make.assert_called_with(job,None)
            if approval:
                call.assert_called_with('submit',ticket=job['ticket'],reviewed=True,result=draft)
            else:
                call.assert_called_with('fail',ticket=job['ticket'])

    @patch.object(members.t,'make',return_value=(draft,1,[]))
    def test_revoked(self,make):
        call=Mock(side_effect=[job,dict(state='cancelled')])
        self.assertEqual(members.process(call,Mock(return_value=True)),'cancelled')

    @patch.object(members.t,'make',return_value=(None,3,['skill']))
    def test_failed_validation(self,make):
        call=Mock(side_effect=[job,dict(state='recorded')])
        self.assertEqual(members.process(call,None),'withheld')
        call.assert_called_with('fail',ticket=job['ticket'])
