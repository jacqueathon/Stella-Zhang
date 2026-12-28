import json
import os
import unittest
from unittest.mock import patch
import members

nightly = members.t.nightly
pilot = members.t.pilot


class ModelSelection(unittest.TestCase):
    def test_default(self):
        with patch.dict(os.environ, {}, clear=True):
            self.assertEqual(nightly.selected_model(), 'qwen4:35b-a3b')

    def test_local_tag(self):
        with patch.dict(os.environ, HYDRA_NETWORK_MODEL='qwen4:fixture'):
            self.assertEqual(nightly.selected_model(), 'qwen4:fixture')
        for tag in ('', 'qwen4', 'test:cloud', 'https://external', 'model:tag@bad'):
            with patch.dict(os.environ, HYDRA_NETWORK_MODEL=tag), self.assertRaises(ValueError):
                nightly.selected_model()

    def test_member_opt_in(self):
        with patch.object(nightly, 'MODEL', 'qwen4:fixture'), patch.object(
                pilot, 'installed', side_effect=lambda m: '7cdf5a0187d5'+'c'*52 if m == nightly.CHECKER else 'a'*64), patch.object(pilot, 'request') as show:
            with patch.dict(os.environ, HYDRA_NETWORK_MEMBER_DIGEST='b'*64), self.assertRaises(ValueError):
                members.check_member_model()
            show.assert_not_called()
            with patch.dict(os.environ, HYDRA_NETWORK_MEMBER_DIGEST='a'*64):
                show.return_value = {'remote_host':'external', 'model_info':{'key':1}}
                with self.assertRaises(ValueError):
                    members.check_member_model()
                show.return_value = {'model_info':{'key':1}}
                members.check_member_model()
                with patch.object(pilot, 'installed', return_value='a'*64), self.assertRaises(ValueError):
                    members.check_member_model()  # The checker is not the approved build.

    def test_new_default_writer_needs_a_pin_and_the_old_one_does_not(self):
        with patch.dict(os.environ, {}, clear=True), patch.object(
                pilot, 'installed', return_value='7cdf5a0187d5'+'c'*52), patch.object(pilot, 'request') as show:
            with patch.object(nightly, 'MODEL', nightly.DEFAULT_MODEL), self.assertRaises(ValueError):
                members.check_member_model()
            with patch.object(nightly, 'MODEL', nightly.CHECKER):
                members.check_member_model()
            show.assert_not_called()

    def test_writer_never_checks_itself(self):
        event = dict(title='Social marketing week', description='Social marketing choices for creators',
                     sessions=['Social marketing choices'], speakers=[])
        sent = []

        def reply(url, payload, timeout=0, **_):
            sent.append((payload['model'], payload.get('think'), timeout))
            return dict(response=json.dumps(dict(evidence='Social marketing choices', question='Which social marketing choices help creators?',
                                                 note='Attendees can compare social marketing choices for creators.')))
        with patch.object(pilot, 'request', reply), patch.object(nightly, 'MODEL', 'qwen4:fixture'):
            with self.assertRaises(ValueError):
                nightly.generate(event, None, 0, '')  # The stand-in reply is not a valid review.
        self.assertEqual([row[:2] for row in sent], [('qwen4:fixture', False), ('qwen2.5:14b', None)])
        self.assertGreaterEqual(sent[0][2], 300)
        self.assertEqual(members.t.checker.MODEL, 'qwen2.5:14b')
