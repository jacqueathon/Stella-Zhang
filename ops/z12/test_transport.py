import unittest
from unittest.mock import patch, MagicMock
import json
import device
import worker

class Transport(unittest.TestCase):
    def test_bound_pair(self):
        with patch.object(device,'local_key',return_value='a'*64) as key:
            self.assertNotEqual(device.fingerprint(),'a'*64)
            key.assert_called_once_with(create=True)

    def test_probe(self):
        with patch.object(device,'local_key',return_value='b'*64), patch.dict(device.os.environ,{'SUPABASE_PUBLISHABLE_KEY':'sb_publishable_example'}), patch.object(device.http.client,'HTTPSConnection') as tls:
            result=tls.return_value.getresponse.return_value
            result.status=200
            result.read.return_value=b'{"paired":true,"enabled":false,"accepting":false,"expires":"later","ignored":1}'
            data=device.Device().probe()
            self.assertNotIn('ignored',data)
            self.assertFalse(data['enabled'])
            tls.assert_called_once_with('ifjnbaphheuhunpvyqvk.supabase.co',timeout=20)
            verb,path,body,headers=tls.return_value.request.call_args.args
            self.assertEqual((verb,path),('POST','/rest/v1/rpc/z12_device'))
            self.assertEqual(json.loads(body),{'p_operation':'probe'})
            self.assertEqual(headers['x-z12-device'],'b'*64)
            result.status=302
            with self.assertRaises(RuntimeError):
                device.Device().probe()

    def test_no_admin_key(self):
        with patch.object(device,'local_key',return_value='c'*64), patch.dict(device.os.environ,{'SUPABASE_PUBLISHABLE_KEY':'sb_secret_example'}):
            with self.assertRaises(ValueError):
                device.Device()

    def test_optional_contacts_only(self):
        with patch.object(worker.http.client,'HTTPConnection') as conn:
            r=conn.return_value.getresponse.return_value
            r.status=200
            r.read.return_value=json.dumps(dict(done_reason='stop',message=dict(content='{"fit":"Example"}'))).encode()
            self.assertEqual(worker.infer('m','x',{},dict(fit='string',contacts='string')),{'fit':'Example'})
            with self.assertRaises(ValueError):
                worker.infer('m','x',{},dict(fit='string',strategy='string'))

    def test_no_auto_approval(self):
        db=MagicMock()
        db.claim.return_value={'id':'j','lease':'t','input':{'skills':'SQL','description':'Example'}}
        with patch('worker.generate',return_value=None):
            self.assertEqual(worker.step(db),'held')
        db.submit.assert_called_once_with(db.claim.return_value,None)
