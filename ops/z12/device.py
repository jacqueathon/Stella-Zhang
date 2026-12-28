"""V12 HTTPS transport. Never print credentials, requests or error bodies."""
import hashlib
import http.client
import json
import os
from pathlib import Path
import re
import secrets
import subprocess

HOST = 'ifjnbaphheuhunpvyqvk.supabase.co'
PATH = '/rest/v1/rpc/z12_device'


def protect(data, decrypt=False):
    # Only pass bytes via private pipes. No command line or history contains the token.
    exe = Path(os.environ['SystemRoot'])/'System32/WindowsPowerShell/v1.0/powershell.exe'
    op = 'Unprotect' if decrypt else 'Protect'
    script = """$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Security
$inputBytes=[Convert]::FromBase64String([Console]::In.ReadToEnd())
$out=[System.Security.Cryptography.ProtectedData]::OPERATION($inputBytes,$null,[System.Security.Cryptography.DataProtectionScope]::CurrentUser)
[Console]::Write([Convert]::ToBase64String($out))""".replace('OPERATION',op)
    import base64
    result = subprocess.run([str(exe),'-NoProfile','-NonInteractive','-Command',script],
                            input=base64.b64encode(data),capture_output=True,check=True,timeout=25)
    return base64.b64decode(result.stdout.strip(),validate=True)


def local_key(create=False):
    if os.name != 'nt':
        raise RuntimeError('Use the authorised Windows account')
    path = Path(os.environ['LOCALAPPDATA'])/'HydraStackZ12'/'worker.dpapi'
    if create and not path.exists():
        path.parent.mkdir(exist_ok=True)
        encrypted=protect(secrets.token_hex(32).encode('ascii'))
        with path.open('xb') as output:
            output.write(encrypted)
    secret=protect(path.read_bytes(),True).decode('ascii')
    if not re.fullmatch('[0-9a-f]{64}',secret):
        raise ValueError('Invalid device file')
    return secret


def fingerprint():
    return hashlib.sha256(local_key(create=True).encode('ascii')).hexdigest()


class Device:
    def __init__(self):
        self.secret=local_key()
        self.key=os.environ.get('SUPABASE_PUBLISHABLE_KEY','')
        if not re.fullmatch(r'sb_publishable_[a-zA-Z0-9_-]+',self.key):
            raise ValueError('Publishable key required')

    def rpc(self,operation,**params):
        conn=http.client.HTTPSConnection(HOST,timeout=20)
        try:
            conn.request('POST',PATH,json.dumps(dict(p_operation=operation,**params)).encode(),
                         {'Content-Type':'application/json','apikey':self.key,'x-z12-device':self.secret})
            response=conn.getresponse()
            if response.status!=200:
                raise RuntimeError('Device request not accepted')
            return json.loads(response.read(1048576))
        finally:
            conn.close()

    def probe(self):
        result=self.rpc('probe')
        if not isinstance(result,dict) or result.get('paired') is not True:
            raise RuntimeError('Pairing unverified')
        return {key:result[key] for key in ('paired','enabled','accepting','expires')}

    def claim(self):
        return self.rpc('claim')

    def submit(self,job,draft):
        return self.rpc('submit',p_candidate=job['id'],p_ticket=job['lease'],p_draft=draft) is True
