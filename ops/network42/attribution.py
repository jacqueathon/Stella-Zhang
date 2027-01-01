from pathlib import Path
from sources import *
from profile_links import ProfileClaims
from concurrent.futures import ThreadPoolExecutor
import collections,os
def attribute(doc,org,leads):
    matches=collections.defaultdict(set)
    # Validate complete cards before attaching LinkedIn icons.
    rows=[{'id':r['name'],'name':r['name'],'title':r['title'],'company':org,'source_url':'source'} for r in leads]
    claims=ProfileClaims()
    claims.cards(rows,str(doc))
    claims.apply(rows)
    for r in rows:
        if r.get('linkedin_url'):matches[r['name']].add(r['linkedin_url'])
    for a in doc.select('a[href]'):
        href=canonical(a['href'])
        if not href:continue
        label=normal(a.get_text(' ',strip=True))
        for r in leads:
            if label==normal(r['name']):matches[r['name']].add(href)
        if label not in ('','linkedin','view profile','linkedin profile','view on linkedin'):continue
        for box in list(a.parents)[:7]:
            txt=normal(box.get_text(' ',strip=True))
            if len(txt)>650:break
            owners=[r for r in leads if normal(r['name']) in txt]
            if len(owners)>1:break
            if len(owners)!=1:continue
            who=owners[0]
            if normal(who['title']).replace(' and ',' & ') not in txt.replace(' and ',' & '):continue
            if len(set(filter(None,(canonical(t.get('href')) for t in box.select('a[href]')))))!=1:break
            matches[who['name']].add(href);break
    return {k:next(iter(v)) for k,v in matches.items() if len(v)==1}
def inspect(home):
    data=json.loads((home/'packets.json').read_text(encoding='utf8'))
    available=[json.loads(f.read_text()) for f in (home/'checks').glob('*.json')]
    paths=collections.defaultdict(dict)
    for p in data:
        for r in p['leads']:
            for s in r['sources']:
                u=s['url']
                if not any(x['url']==u and x['state']=='ok' for x in available):continue
                if sum(u in [v['url'] for v in a['sources']] for a in p['leads'])<2 and ('epwealth.com' not in u and 'canvasworldwide' not in u and 'advertisingweek' not in u):continue
                paths[urlsplit(u).netloc][u]=p
    out=home/'attribution';out.mkdir(exist_ok=True)
    def handle(item):
        h,urls=item
        for j,(u,p) in enumerate(urls.items()):
            f=out/(h+str(j)+'.json')
            if f.exists():continue
            res=dict(url=u)
            try:
                doc,body,links,n=fetch(u,set(urls))
                res.update(state='ok',size=n,links=attribute(doc,p['name'],p['leads']),count=sum(1 for t in doc.select('a[href]') if canonical(t['href'])))
            except Exception as ex:res.update(state=str(getattr(ex,'code',type(ex).__name__)))
            f.write_text(json.dumps(res))
            if res['state']=='429':break
            time.sleep(3)
    with ThreadPoolExecutor(3) as pool:list(pool.map(handle,paths.items()))
if __name__=='__main__':inspect(Path(sys.argv[1]))
