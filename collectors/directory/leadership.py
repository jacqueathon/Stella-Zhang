"""Conservative extraction of explicitly adjacent public name/title facts."""
import re
from html.parser import HTMLParser
from urllib.parse import urlsplit

BLOCKS=set('h1 h2 h3 h4 h5 h6 p div li td th section article main header footer address dt dd'.split())
SKIP={'script','style','noscript','svg','nav'}
NAME_WORD=re.compile(r"^[^\W\d_][\w.'’\-]*$",re.UNICODE)
ROLE=re.compile(r'^(?:(?:Acting|Interim|Global|Regional|Corporate|Senior|Executive|Group|Managing|Associate|Assistant|Deputy|Founder|Co-Founder|Vice|Chief|Country|Head|President|CEO|CFO|COO|CTO|CIO|CMO|CHRO|SVP|EVP|VP|Dean|Provost|Chancellor|General|Portfolio|Investment|Director|Librarian|Secretary|Chair)\b)',re.I)
ROLE_CORE=re.compile(r'\b(?:president|chief|officer|dean|provost|chancellor|counsel|director|head of|CEO|CFO|COO|CTO|CIO|CMO|CHRO|SVP|EVP|VP|chair|portfolio manager|investment analyst|librarian|secretary)\b',re.I)

def clean(s):return ' '.join(s.split())
def name_ok(s):
    words=s.replace(',','').split()
    return 2<=len(words)<=7 and len(s)<=100 and all(NAME_WORD.fullmatch(w) and (w[0].isupper() or w.lower() in {'de','da','del','van','von','la','al','di','du','bin','bint'}) for w in words) and not re.search(r'\b(leadership|team|board|management|chief|president|director|executive|officer|committee|company|university|learn|read|our|about|contact|dean|school|global|vice|senior|general|meet|group|financial|business|technology|marketing|operations)\b',s,re.I)

def role_ok(s):
    return 2<=len(s)<=145 and ROLE.search(s) and ROLE_CORE.search(s) and not re.search(r'\b(former|retired|previously|joined|serves|was|is|has|holds|worked|prior|since|years|experience)\b|[.!?](?:\s|$)|@|https?://',s,re.I)

class Blocks(HTMLParser):
    def __init__(self,body):
        super().__init__(convert_charrefs=True);self.items=[];self.parts=[];self.skip=[];self.feed(body);self.flush()
    def flush(self):
        v=clean(' '.join(self.parts));self.parts=[]
        if v:self.items.append(v)
    def handle_starttag(self,tag,attrs):
        if tag in SKIP:self.flush();self.skip.append(tag)
        if self.skip:return
        if tag in BLOCKS:self.flush()
        if tag=='br':self.parts.append('\n')
    def handle_endtag(self,tag):
        if self.skip:
            if tag==self.skip[-1]:self.skip.pop()
            return
        if tag in BLOCKS:self.flush()
    def handle_data(self,data):
        if not self.skip:self.parts.append(data)

def section(items,source):
    start=source.get('start','').casefold()
    stop=source.get('stop','').casefold()
    if start:
        i=next((i for i,s in enumerate(items) if s.casefold()==start),None)
        if i is None:return []
        items=items[i+1:]
    if stop:
        i=next((i for i,s in enumerate(items) if s.casefold()==stop),None)
        if i is not None:items=items[:i]
    return items

def pairs(body,source):
    items=section(Blocks(body).items,source)
    mode=source['mode']
    for i,v in enumerate(items):
        if mode=='merage' and v.startswith('Dean ') and name_ok(v[5:]):
            yield v[5:], 'Dean, Paul Merage School of Business'
            continue
        # Some official directories use one text block with a comma separating name/title.
        if mode in {'comma','pairs'}:
            for m in re.finditer(r',\s+',v):
                name,title=v[:m.start()],v[m.end():]
                if name_ok(name) and role_ok(title):
                    yield name,title
                    break
        if mode=='pairs':
            # Cards sometimes place a name and title in one block, separated by a line break.
            # Split only at an explicit role prefix and require a complete person-like name.
            for m in re.finditer(r'\s+',v):
                name,title=v[:m.start()],v[m.end():]
                if name_ok(name) and role_ok(title):
                    yield name,title
                    break
        if i+1>=len(items) or not name_ok(v):continue
        title=items[i+1]
        if role_ok(title):
            yield v,title
        elif mode=='merage' and re.match(r'^Master (?:of|in) ',title) and len(title)<=100:
            # Only in the explicit faculty directors section.
            if 'Graduate Program Faculty Directors' in items[:i]:
                yield v,'Graduate Program Faculty Director, '+title
