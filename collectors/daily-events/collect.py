"""Bounded, public official-site event collection. No account data, tokens or database writes."""
import argparse
import datetime as dt
import hashlib
import html
import json
import pathlib
import re
import sys
import time
import urllib.parse as u
import urllib.request as req
import urllib.robotparser as robots
from html.parser import HTMLParser

USER_AGENT = "HydraStackEvents/1.0 (public calendar research; respectful crawl)"
MAX_BYTES = 2_000_000
MAX_EVENTS_PER_SOURCE = 25

def clean(s, limit=1000):
    if not isinstance(s, str):
        return ""
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]*>", " ", s))).strip()[:limit]

def safe_url(url, host):
    p = u.urlsplit(url)
    if p.scheme != "https" or p.hostname != host or p.username or p.password or p.port not in (None, 443):
        raise ValueError("not approved HTTPS source")
    return u.urlunsplit(("https", host, p.path, "", ""))

class NoRedirect(req.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

def fetch(url, host, opener):
    url = safe_url(url, host)
    with opener.open(req.Request(url, headers={"User-Agent":USER_AGENT, "Accept":"text/html,text/plain,application/json"}), timeout=15) as response:
        if response.status != 200 or safe_url(response.geturl(), host) != url:
            raise ValueError("unexpected response")
        body = response.read(MAX_BYTES+1)
        if len(body) > MAX_BYTES:
            raise ValueError("response too large")
        return body.decode("utf-8", errors="replace")

class Page(HTMLParser):
    def __init__(self, body):
        super().__init__(convert_charrefs=True)
        self.links, self.scripts, self.buffer, self.json_script = [], [], [], False
        self.feed(body)
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "a" and attrs.get("href"):
            self.links.append(attrs["href"])
        if tag == "script" and attrs.get("type","").lower() == "application/ld+json":
            self.json_script, self.buffer = True, []
    def handle_data(self, data):
        if self.json_script:
            self.buffer.append(data)
    def handle_endtag(self, tag):
        if tag == "script" and self.json_script:
            self.json_script = False
            try: self.scripts.append(json.loads("".join(self.buffer)))
            except (ValueError, TypeError): pass

def nodes(value):
    if isinstance(value,list):
        for item in value: yield from nodes(item)
    elif isinstance(value,dict):
        yield value
        for key in ("@graph","itemListElement","item","event"):
            if key in value: yield from nodes(value[key])

def candidates(page, source):
    result = set()
    for href in page.links + source.get("seeds",[]):
        try:
            url = safe_url(u.urljoin(source["listing"],href),source["host"])
            if re.fullmatch(source["pattern"],u.urlsplit(url).path): result.add(url)
        except (ValueError, TypeError): pass
    return sorted(result)[:MAX_EVENTS_PER_SOURCE]

def event_records(page,url,source,today):
    for blob in page.scripts:
        for node in nodes(blob):
            typ = node.get("@type",[])
            typ = [typ] if isinstance(typ,str) else typ
            if not isinstance(typ,list) or not any(isinstance(t,str) and (t=="Event" or t.endswith("Event")) for t in typ): continue
            title,start = clean(node.get("name"),200),node.get("startDate")
            if not title or not isinstance(start,str): continue
            try:
                date = dt.date.fromisoformat(start[:10])
                if start != date.isoformat(): dt.datetime.fromisoformat(start.replace("Z","+00:00"))
            except ValueError: continue
            if not today <= date <= today+dt.timedelta(days=180): continue
            if any(x in str(node.get("eventStatus","")).lower() for x in ("cancelled","canceled","postponed","rescheduled")): continue
            location=node.get("location",{})
            if isinstance(location,dict): venue=clean(location.get("name"),200)
            else: venue=clean(location,200)
            desc=clean(node.get("description"),1200)
            # Structured source only. No attendee lists, email, phone, or full page bodies.
            fields={"title":title,"start":start,"venue":venue,"source_url":url,"organiser":source["name"]}
            # Avoid republishing source descriptions verbatim; only short public factual snippets
            # for review. No personal contact fields, registration payload or private access.
            snippet=re.sub(r"[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|(?:\+?1[- .]?)?\(?\d{3}\)?[- .]?\d{3}[- .]?\d{4}","[redacted]",desc)
            # Cap excerpt at 25 words.
            fields["source_excerpt"]=" ".join(snippet.split()[:25])
            fields["event_id"]="evt-"+hashlib.sha256(f"{url}|{start}|{title}".encode()).hexdigest()[:24]
            fields["input_hash"]=hashlib.sha256(json.dumps(fields,sort_keys=True,ensure_ascii=False).encode()).hexdigest()
            fields["collected_at"]=dt.datetime.now(dt.timezone.utc).isoformat()
            yield fields

def collect(sources,today,fetcher=None):
    opener=req.build_opener(NoRedirect())
    fetcher=fetcher or (lambda url,host:fetch(url,host,opener))
    all_events,report={},[]
    for source in sources:
        stats={"source":source["name"],"candidates":0,"accepted":0,"unparsed":0,"errors":0}
        try:
            root=f"https://{source['host']}"
            rp=robots.RobotFileParser()
            rp.parse(fetcher(root+"/robots.txt",source["host"]).splitlines())
            if not rp.can_fetch(USER_AGENT,source["listing"]): raise ValueError("robots excluded")
            listing=Page(fetcher(source["listing"],source["host"]))
            urls=candidates(listing,source); stats["candidates"]=len(urls)
            for url in urls:
                if not rp.can_fetch(USER_AGENT,url): continue
                try:
                    if fetcher is not None: time.sleep(0.25)
                    records=list(event_records(Page(fetcher(url,source["host"])),url,source,today))
                    if not records: stats["unparsed"]+=1
                    for record in records:
                        all_events[record["event_id"]]=record; stats["accepted"]+=1
                except Exception: stats["errors"]+=1
        except Exception: stats["errors"]+=1
        report.append(stats)
    return list(all_events.values()),report

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("--output", default="event-batch")
    args=ap.parse_args()
    base=pathlib.Path(__file__).parent
    sources=json.loads((base/"sources.json").read_text())
    now=dt.datetime.now(dt.timezone.utc)
    records,report=collect(sources,now.date())
    out=pathlib.Path(args.output); out.mkdir(parents=True,exist_ok=True)
    (out/"events.jsonl").write_text("".join(json.dumps(x,ensure_ascii=False)+"\n" for x in records),encoding="utf-8")
    (out/"report.json").write_text(json.dumps({"generated_at":now.isoformat(),"count":len(records),"sources":report},indent=2))
    print(json.dumps({"count":len(records),"sources":report}))
    # No false success, retain diagnostics as artifact on zero results.
    return 0 if records else 1

if __name__=="__main__": sys.exit(main())
