import json
import unittest
from unittest.mock import Mock, patch
import nightly as n


class Tests(unittest.TestCase):
    @patch.object(n.pilot,'request')
    def test_smoke(self, send):
        raw = dict(note='Listen carefully',question='Which metrics?',evidence='Retention research')
        for ctx in (None,n.CONTEXT):
            if ctx:
                raw.update(intro='Good morning',prep='Read up',follow='Send thanks')
            send.return_value = dict(response=json.dumps(raw))
            self.assertEqual(n.draft(n.SAMPLE,ctx),raw)
            self.assertEqual(send.call_args.args[0],'http://127.0.0.1:11434/api/generate')
        send.return_value = dict(response=json.dumps(dict(raw,evidence='Invented')))
        self.assertRaises(ValueError,n.draft,n.SAMPLE,n.CONTEXT)

    def test_disabled(self):
        client=Mock()
        client.call.return_value={'state':'off'}
        self.assertFalse(n.run_one(client))
        client.call.assert_called_once_with('claim')

    @patch.object(n,'draft',side_effect=ValueError)
    def test_bad_result(self, model):
        client=Mock()
        client.call.return_value=dict(ticket='example',event=n.SAMPLE,context=None)
        self.assertFalse(n.run_one(client))
        client.call.assert_called_with('fail',ticket='example')
