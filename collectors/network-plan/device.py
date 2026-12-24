"""Windows-only pilot launcher. The local credential is protected by Windows DPAPI."""
import ctypes as ct
import hashlib
import os
from pathlib import Path
import secrets
import subprocess
import sys

HERE=Path(__file__).resolve().parent
HOME=Path(os.getenv('LOCALAPPDATA','.'))/'HydraStack'/'NetworkingTrial'
FILE=HOME/'jordan.bin'


class Blob(ct.Structure):
    _fields_=[('size',ct.c_uint32),('data',ct.c_void_p)]


def protect(data, decrypt=False):
    raw=ct.create_string_buffer(data)
    src=Blob(len(data),ct.addressof(raw))
    dst=Blob()
    lib=ct.windll.crypt32
    fn=lib.CryptUnprotectData if decrypt else lib.CryptProtectData
    if not fn(ct.byref(src),None,None,None,None,1,ct.byref(dst)):
        raise RuntimeError('Windows could not unlock this device. Use the original Windows account.')
    try:
        return ct.string_at(dst.data,dst.size)
    finally:
        ct.windll.kernel32.LocalFree(ct.c_void_p(dst.data))


def main(action):
    if sys.platform!='win32' or not os.getenv('LOCALAPPDATA'):
        raise SystemExit('Run from your Windows account.')
    HOME.mkdir(parents=True,exist_ok=True)
    if action=='pair' and not FILE.exists():
        encrypted=protect(secrets.token_hex(32).encode('ascii'))
        with FILE.open('xb') as f:
            f.write(encrypted)
    if not FILE.exists():
        raise SystemExit('Run pair first.')
    token=protect(FILE.read_bytes(),True)
    if action=='pair':
        print('Send only this public fingerprint to Zal:',hashlib.sha256(token).hexdigest())
        return 0
    if action not in ('trial','status'):
        raise SystemExit('Use pair, status or trial.')
    with (HOME/'latest.log').open('wb') as log:
        proc=subprocess.run([sys.executable,'-u',str(HERE/'nightly.py'),'--'+action],
                            input=token+b'\n',stdout=log,stderr=subprocess.STDOUT)
    print((HOME/'latest.log').read_text(errors='replace'))
    return proc.returncode


if __name__=='__main__':
    sys.exit(main(sys.argv[1] if len(sys.argv)==2 else 'help'))
