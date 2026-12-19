"""Extract only county-level certified H-1B LCA employer counts."""
import collections
import json
import re
import sys
import xml.etree.ElementTree as ET
import zipfile

columns = {'B':'CASE_STATUS','F':'VISA_CLASS','T':'EMPLOYER_NAME',
           'BS':'WORKSITE_COUNTY','BT':'WORKSITE_STATE'}
cell = re.compile(rb'<c r="(B|F|T|BS|BT)\d+"[^>]* t="s"[^>]*><v>(\d+)</v>')
counts = collections.Counter()
with zipfile.ZipFile(sys.argv[1]) as book:
    if sum(i.file_size for i in book.infolist()) > 3_000_000_000:
        raise ValueError('Unexpected workbook size')
    strings = [''.join(el.itertext()).strip() for el in
               ET.fromstring(book.read('xl/sharedStrings.xml'))]
    with book.open('xl/worksheets/sheet1.xml') as sheet:
        tail = b''
        header = True
        while chunk := sheet.read(1 << 20):
            rows = (tail + chunk).split(b'</row>')
            tail = rows.pop()
            if len(tail) > 8_000_000:
                raise ValueError('Unsupported worksheet')
            for row in rows:
                fields = {k.decode():strings[int(v)] for k,v in cell.findall(row)}
                if header:
                    if fields != columns:
                        raise ValueError('Unexpected LCA columns')
                    header = False
                    continue
                county = fields.get('BS','').upper().removesuffix(' COUNTY')
                if (county in ('LOS ANGELES','ORANGE') and fields.get('BT','').upper() in ('CA','CALIFORNIA')
                    and fields.get('F') == 'H-1B' and fields.get('B') == 'Certified'
                    and fields.get('T')):
                    counts[fields['T'].upper(),county] += 1
if not counts:
    raise ValueError('No matching LCAs')
print(json.dumps([[name,county,n] for (name,county),n in counts.most_common()]))
