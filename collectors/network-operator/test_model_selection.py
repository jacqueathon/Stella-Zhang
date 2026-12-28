import os
import unittest
from unittest.mock import patch
import members

nightly = members.t.nightly
pilot = members.t.pilot


class ModelSelection(unittest.TestCase):
    def test_default(self):
        with patch.dict(os.environ, {}, clear=True):
            self.assertEqual(nightly.selected_model(), 'qwen2.5:14b')

    def test_local_tag(self):
        with patch.dict(os.environ, HYDRA_NETWORK_MODEL='qwen4:fixture'):
            self.assertEqual(nightly.selected_model(), 'qwen4:fixture')
        for tag in ('', 'qwen4', 'test:cloud', 'https://external', 'model:tag@bad'):
            with patch.dict(os.environ, HYDRA_NETWORK_MODEL=tag), self.assertRaises(ValueError):
                nightly.selected_model()

    def test_member_opt_in(self):
        with patch.object(nightly, 'MODEL', 'qwen4:fixture'), patch.object(
                pilot, 'installed', return_value='a'*64), patch.object(pilot, 'request') as show:
            with patch.dict(os.environ, HYDRA_NETWORK_MEMBER_DIGEST='b'*64), self.assertRaises(ValueError):
                members.check_member_model()
            show.assert_not_called()
            with patch.dict(os.environ, HYDRA_NETWORK_MEMBER_DIGEST='a'*64):
                show.return_value = {'remote_host':'external', 'model_info':{'key':1}}
                with self.assertRaises(ValueError):
                    members.check_member_model()
                show.return_value = {'model_info':{'key':1}}
                members.check_member_model()
