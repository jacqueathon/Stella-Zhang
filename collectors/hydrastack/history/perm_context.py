"""Local, aggregate-only PERM recruitment checks for government XLSX files."""
from collections import defaultdict
from datetime import date, timedelta, datetime
from html import unescape
import json
from pathlib import Path
import re
import sys
import zipfile

from review_gaps import norm, quarter

# Do not remove arbitrary suffixes from short names or map subsidiaries automatically.
def legal(x):
    return norm(re.sub(r'[\s,]+(incorporated|inc\.?|llc|l\.l\.c\.?|corporation|corp\.?|ltd\.?)\s*$','',x,flags=re.I))


def parseday(value):
    value = str(value).strip()
    if re.fullmatch(r'\d{5}(?:\.0+)?',value):
        return date(1899,12,30)+timedelta(days=int(float(value)))
    for fmt in ('%m/%d/%Y','%Y-%m-%d','%Y-%m-%d %H:%M:%S'):
        try:
            return datetime.strptime(value,fmt).date()
        except ValueError:
            pass
    return None


def scan(filename, directory):
    cities = {norm(c) for c in json.loads((directory/'cities.json').read_text())}
    names = {}
    for t in json.loads((directory/'targets.json').read_text()):
        for key in t['aliases']:
            if names.setdefault(key,t['name'])!=t['name']:
                raise ValueError('Ambiguous registry')
    # Only read required columns from the official simple worksheet layout.
    with zipfile.ZipFile(filename) as z:
        shared = [unescape(s.decode()) for s in re.findall(rb'<si><t(?: [^>]*)?>(.*?)</t></si>',
                  z.read('xl/sharedStrings.xml'),re.S)]
        # Reject any rich text cells rather than shifting shared-string indices.
        if len(shared)!=z.read('xl/sharedStrings.xml').count(b'<si>'):
            raise ValueError('Unexpected shared string layout')
        def readrow(buf, pattern):
            fields = {}
            for column,attr,value in pattern.findall(buf):
                fields[column] = shared[int(value)] if b't="s"' in attr else value.decode()
            return fields
        def rows():
            buf=b''
            with z.open('xl/worksheets/sheet1.xml') as doc:
                while part:=doc.read(1048576):
                    items=(buf+part).split(b'</row>')
                    buf=items.pop()
                    yield from items
        stream=rows()
        def cells(columns):
            return re.compile(rb'<c r="('+columns+rb')\d+"([^>]*)><v>([^<]*)</v>')
        header={v:k for k,v in readrow(next(stream),cells(b'[A-Z]+')).items()}
        def pick(*keys):
            return next(header[k] for k in keys if k in header)
        emp=pick('EMP_BUSINESS_NAME','EMPLOYER_NAME')
        city=pick('PRIMARY_WORKSITE_CITY','WORKSITE_CITY')
        state=pick('PRIMARY_WORKSITE_STATE','WORKSITE_STATE')
        filed=pick('RECEIVED_DATE','CASE_RECEIVED_DATE')
        job=pick('JOB_TITLE')
        agency=pick('RECR_INFO_JOB_START_DATE','SWA_JOB_ORDER_START_DATE')
        website=pick('RECR_OCC_EMP_WEBSITE_FROM','EMPLOYER_WEBSITE_FROM_DATE','EMPLOYER_WEBSITE_FROM')
        pattern=cells(b'|'.join([emp,city,state,filed,job,agency,website]))
        output=set()
        total=0
        for row in stream:
            total+=1
            r=readrow(row,pattern)
            if norm(r.get(state)) not in ('ca','california') or norm(r.get(city)) not in cities:
                continue
            owner=names.get(norm(r.get(emp))) or names.get(legal(r.get(emp,'')))
            received=parseday(r.get(filed))
            if not owner or not received or not norm(r.get(job)):
                continue
            for col,kind in [(agency,'agency'),(website,'website')]:
                day=parseday(r.get(col))
                if day and 2022<=day.year<=2025 and day<=received:
                    output.add((owner,quarter(day),day.isoformat(),norm(r[city]),kind))
        return total, sorted(output)


if __name__=='__main__':
    for f in sys.argv[1:]:
        total,events=scan(Path(f),Path('.'))
        print(f,total,len(events),len(set(e[:2] for e in events)),flush=True)
        Path(Path(f).name+'.json').write_text(json.dumps(events))
