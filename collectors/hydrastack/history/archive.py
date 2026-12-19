"""Public early-career archive sampler. Never writes to the active vacancy tables."""
from pathlib import Path
import datetime as dt, re,json,urllib.parse as url,urllib.request as u,collections,csv,os
os.chdir(Path(__file__).resolve().parent)
from gather import download
def key(s):return re.sub('[^a-z0-9]','',s.lower())
names={key(x):x for x in json.load(open('names.json'))}
names.update(anduril='Anduril Industries',rocketlabusa='Rocket Lab',rocketlabcorporation='Rocket Lab',disney='Disney / Disneyland Resort',playstation='PlayStation Global',experian='Experian')
cities='Los Angeles|Santa Monica|Long Beach|Hawthorne|Irvine|Costa Mesa|El Segundo|Torrance|Anaheim|Orange|Newport Beach|Pasadena|Culver City|Burbank|Tustin|Santa Ana|Lake Forest'
def local(loc):return bool(re.search(r'\b('+cities+r'),\s*(?:CA|California)\b',loc,re.I))
def write(fn,rows):
 with open(fn,'w',encoding='utf-8-sig',newline='') as f:
  w=csv.DictWriter(f,fieldnames=rows[0].keys());w.writeheader()
  for x in rows:w.writerow({k:("'"+v if isinstance(v,str) and v.lstrip().startswith(('=','+','-','@')) else v) for k,v in x.items()})
def stamp(t):return dt.datetime.fromtimestamp(float(t),dt.timezone.utc).date().isoformat()
def canon(link):
 p=url.urlsplit(link)
 return url.urlunsplit(('https',p.netloc.lower(),p.path.rstrip('/'),url.urlencode([(k,v) for k,v in url.parse_qsl(p.query) if not k.startswith(('utm_','gh_src','gh_jid','ref'))]),''))
def collect():
 today=dt.date.today()
 sources=[];seen=set();data=[];legacy=[]
 for year in range(2022,today.year+1):
  for md in ['06-30','12-31']:
   cut=min(str(year)+'-'+md,today.isoformat())
   if cut in seen:continue
   seen.add(cut)
   for repo in ['Summer2026-Internships','New-Grad-Positions']:
    path=Path(repo+'.'+cut)
    result=dict(repository=repo,cutoff=cut,commit='',observed='',format='unavailable',rows=0)
    sources.append(result)
    try:
     a=download('https://api.github.com/repos/SimplifyJobs/'+repo+'/commits?sha=dev&until='+cut+'T23:59:59Z&per_page=1',path)
     if not a:continue
     sha=a[0]['sha'];asof=a[0]['commit']['committer']['date'][:10]
     assert re.fullmatch('[a-f0-9]{40}',sha) and asof<=cut
     result.update(commit=sha,observed=asof)
     base='https://raw.githubusercontent.com/SimplifyJobs/'+repo+'/'+sha+'/'
     try:
      if Path(str(path)+".md").exists():raise u.HTTPError(base,404,"cached Markdown",None,None)
      arr=download(base+'.github/scripts/listings.json',Path(sha+'.json'))
     except u.HTTPError as err:
      if err.code!=404:raise
      p=Path(str(path)+'.md')
      if not p.exists():p.write_bytes(u.urlopen(base+'README.md',timeout=35).read())
      lines=p.read_text(encoding='utf8').splitlines()
      result.update(format='README only',rows=len(lines))
      for no,line in enumerate(lines,1):
       parts=line.strip().strip('|').split('|')
       if len(parts)<3 or not local(parts[1]):continue
       co=names.get(key(parts[0].split(']')[0]))
       if not co:continue
       legacy.append(dict(company=co,seen_in_archive=asof,location=parts[1].strip(),evidence='https://github.com/SimplifyJobs/'+repo+'/blob/'+sha+'/README.md#L'+str(no)))
      continue
     result.update(format='structured',rows=len(arr))
     for x in arr:
      co=names.get(key(x.get('company_name') or ''))
      loc='; '.join(x.get('locations') or [])
      if not co or not local(loc) or not x.get('date_posted') or not x.get('title') or not str(x.get('url')).startswith('https://'):continue
      d=stamp(x['date_posted'])
      if not '2022-01-01'<=d<=asof:continue
      data.append(dict(company=co,date=d,quarter=d[:4]+' Q'+str((int(d[5:7])-1)//3+1),title=x['title'].strip(),locations=loc,analyst=bool(re.search(r'\banalyst\b',x['title'],re.I)),source=repo,commit=sha,archive_id=x.get('id',''),url=x['url']))
    except Exception as e:result.update(format="error");print('Source unavailable',repo,cut,e)
 out=[];ids=set();urls=set();pairs=set()
 for row in data:
  a=row['archive_id'];b=canon(row['url']);pair=(row['company'],key(row['title']),row['date'],row['locations'])
  if (a and a in ids) or b in urls or pair in pairs:continue
  ids.add(a);urls.add(b);pairs.add(pair);out.append(row)
 write('sources.csv',sources)
 if any(s["format"]=="error" for s in sources):raise RuntimeError("Incomplete archive. Check sources.csv and retry. Existing results retained.")
 if legacy:write('historical-mentions.csv',legacy)
 if not out:raise RuntimeError('No dated matches. Inspect sources.csv')
 write('archive.csv',out)
 print('Dated',len(out),collections.Counter(x['date'][:4] for x in out),'legacy mentions',len(legacy),'analysts',sum(x['analyst'] for x in out))
 print(collections.Counter(x['company'] for x in out))
if __name__=='__main__':collect()
