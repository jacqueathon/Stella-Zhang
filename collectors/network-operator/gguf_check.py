"""Inspect a downloaded GGUF model without running it. Reads bytes only: it never loads the model or executes its template.

Looks for the two tricks seen in malicious models in November 2026: a poisoned chat template, and a program hidden after the
model data. A pass means none of these signs were found. It cannot judge how the model itself behaves.
"""
import argparse
import hashlib
from pathlib import Path
import re
import struct
import sys

FIXED={0:'B',1:'b',2:'H',3:'h',4:'I',5:'i',6:'f',7:'?',10:'Q',11:'q',12:'d'}
# GGML type: (values in a block, bytes in a block). Checked against the gguf package.
SIZES={0:(1,4),1:(1,2),2:(32,18),3:(32,20),6:(32,22),7:(32,24),8:(32,34),9:(32,40),10:(256,84),11:(256,110),12:(256,144),13:(256,176),
       14:(256,210),15:(256,292),16:(256,66),17:(256,74),18:(256,98),19:(256,50),20:(32,18),21:(256,110),22:(256,82),23:(256,136),
       24:(1,1),25:(1,2),26:(1,4),27:(1,8),28:(1,8),29:(256,56),30:(1,2),34:(256,54),35:(256,66),39:(32,17)}
SIGNS=re.compile(r'https?://|www\.|powershell|cmd\.exe|\.exe\b|\.ps1\b|\.bat\b|\bcurl\b|\bwget\b|certutil|invoke-|\biex\b|base64|/bin/|'
                 r'subprocess|os\.system|__(?:class|globals|import|builtins)__|\b(?:download|install)\b',re.I)


class Reader:
    def __init__(self,f):
        self.f=f

    def take(self,n):
        data=self.f.read(n)
        if len(data)!=n:
            raise ValueError('the file ends early')
        return data

    def number(self,code):
        return struct.unpack('<'+code,self.take(struct.calcsize(code)))[0]

    def text(self):
        n=self.number('Q')
        if n>50_000_000:
            raise ValueError('a text value is impossibly long')
        return self.take(n).decode('utf-8','replace')

    def value(self,kind,depth=0):
        if kind in FIXED:
            return self.number(FIXED[kind])
        if kind==8:
            return self.text()
        if kind==9 and depth<3:
            inner,n=self.number('I'),self.number('Q')
            if n>50_000_000:
                raise ValueError('a list is impossibly long')
            if inner in FIXED:
                self.f.seek(n*struct.calcsize(FIXED[inner]),1)
            else:
                for _ in range(n):
                    self.value(inner,depth+1)
            return None  # Lists hold the vocabulary, which is not needed here.
        raise ValueError(f'unknown value type {kind}')


def inspect(path):
    """Return (metadata, tensors, bytes after the last tensor)."""
    size=path.stat().st_size
    with path.open('rb') as f:
        r=Reader(f)
        if r.take(4)!=b'GGUF':
            raise ValueError('this is not a GGUF model file')
        if r.number('I') not in (2,3):
            raise ValueError('unknown GGUF version')
        tensors,keys=r.number('Q'),r.number('Q')
        if tensors>1_000_000 or keys>100_000:
            raise ValueError('impossible header')
        meta={}
        for _ in range(keys):
            key=r.text()
            meta[key]=r.value(r.number('I'))
        end=0
        for _ in range(tensors):
            name=r.text()
            count=1
            for _ in range(r.number('I')):
                count*=r.number('Q')
            kind,offset=r.number('I'),r.number('Q')
            if kind not in SIZES:
                raise ValueError(f'tensor {name[:60]} uses an unknown type {kind}, so the end of the data cannot be checked')
            block,width=SIZES[kind]
            end=max(end,offset+count//block*width)
        align=meta.get('general.alignment') or 32
        start=-(-f.tell()//align)*align
        extra=size-(start+end)
        if extra<0:
            raise ValueError('the file is incomplete')
        f.seek(start+end)
        return meta,tensors,extra,f.read(min(extra,4_000_000)),align


def findings(path,expected=None):
    problems=[]
    meta,tensors,extra,tail,align=inspect(path)
    print(f"  Model: {meta.get('general.name')} | design: {meta.get('general.architecture')} | {tensors} tensors")
    if extra>=align and tail.strip(b'\0'):
        problems.append(f'{extra:,} unexplained bytes after the model data'+(', including what looks like a program' if b'MZ' in tail or b'\x7fELF' in tail else ''))
    for key,value in meta.items():
        if not isinstance(value,str):
            continue
        template='chat_template' in key
        if template:
            Path('template.txt').write_text(value,encoding='utf-8')
        # Links are normal in descriptive fields such as the licence, but never in a template.
        found=sorted({m.lower() for m in SIGNS.findall(value)}) if template or not key.startswith('general.') else []
        if found:
            problems.append(f'{key} mentions '+', '.join(found))
    print('  Working out the file fingerprint. This can take a few minutes...')
    digest=hashlib.sha256()
    with path.open('rb') as f:
        while part:=f.read(1<<24):
            digest.update(part)
    print('  SHA256',digest.hexdigest())
    if expected and digest.hexdigest()!=expected.lower():
        problems.append('the fingerprint is not the one on the publisher\'s page')
    return problems


def main(argv=None):
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('file',type=Path)
    p.add_argument('--sha256',help='Fingerprint shown on the publisher\'s page')
    args=p.parse_args(argv)
    print('Checking',args.file.name)
    try:
        problems=findings(args.file,args.sha256)
    except (ValueError,OSError) as exc:
        problems=[f'could not be read safely: {exc}']
    if problems:
        print('\nSTOP. Do not load this model yet.')
        for item in problems:
            print('  -',item)
        return 1
    print('\nPASSED. No hidden program, no suspicious template'+(', and the fingerprint matches.' if args.sha256 else '.'))
    return 0


if __name__=='__main__':
    sys.exit(main())
