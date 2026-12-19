import json,urllib.request as u
def download(url,p):
 if not p.exists():
  with u.urlopen(u.Request(url,headers={'User-Agent':'HydraStack-Archive/1.0'}),timeout=50) as f:raw=f.read()
  json.loads(raw);p.write_bytes(raw)
 return json.loads(p.read_bytes())
