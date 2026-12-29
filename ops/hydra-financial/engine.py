"""Private financial snapshots. No model calls, public writes or network here."""
import json
from datetime import date, timedelta
from pathlib import Path
from collections import defaultdict
from urllib.parse import urlsplit

from finance import from_cache
from relations import _safe

ROOT = Path(__file__).resolve().parent
DIRECTORY = json.loads((ROOT/'directory.json').read_text())
STATEMENTS = json.loads((ROOT/'statements.json').read_text())
# These brands and ventures require their own statements. Never assign another
# issuer's financials or infer financial performance from ownership.
SEPARATE = {'PlayStation Global','Twitch','Zoox','Naughty Dog','Liquid I.V.',
            'NC America','Rivian and Volkswagen Group Technologies','TCL North America',
            'Terran Orbital Corporation','Fanatics Collectibles','ICEYE US'}
DAY = timedelta(days=1)
iso = date.fromisoformat


def official(url, cfg):
    if urlsplit(url).hostname == 'www.sec.gov':
        return bool(cfg['cik']) and url.startswith(
            f"https://www.sec.gov/Archives/edgar/data/{cfg['cik']}/")
    return _safe(url,cfg['hosts'])


def baseline(rec, cfg, today):
    start, end = iso(rec['start']), iso(rec['end'])
    if not 80 <= (end-start).days+1 <= 100 or rec['name'] != cfg['name']:
        raise ValueError('Invalid quarter')
    if 'annual' in rec:
        year, first = rec['annual'], rec['nine']
        if not (year['start']==first['start'] and year['end']==rec['end']
                and iso(first['end'])+DAY==start and 350<=(end-iso(year['start'])).days<=377):
            raise ValueError('Different fiscal bases')
        amount = year['value'] - first['value']
        sources = [dict(x,tag=rec['tag']) for x in [year,first]]
    else:
        amount = rec['revenue']
        sources = [dict(url=rec['url'],tag=rec['tag'],filed=rec['filed'])]
    if type(amount)!=int or amount<0 or not all(official(s['url'],cfg)
            and iso(s.get('end',rec['end']))<=iso(s['filed'])<=today for s in sources):
        raise ValueError('Unverified source or amount')
    return dict(start=str(start),end=str(end),metrics={'revenue':dict(value=amount,unit='USD',
                method='reported' if len(sources)==1 else 'derived',sources=sources)})


def cached(row, cfg, today):
    if not cfg['cik']:
        return []
    facts = list(row['cache'])
    # V2.0 may have newer amendments than the scheduled market observations.
    for q in (row['quarters'] or []) if row['cik']==cfg['cik'] else []:
        for m in q['metrics'].values():
            facts.append(dict(period=q['end'],accn=m['accession'],facts=dict(
                cik=cfg['cik'],start=q['start'],filed=m['filed'],form='stored_quarter',usd={m['tag']:m['usd']})))
    if cfg['cik']==1571283:
        # A REIT's contracts-with-customers amount excludes rents. Only the
        # consolidated Revenues concept matches the income statement here.
        facts=[dict(f,facts=dict(f['facts'],usd={k:v for k,v in f['facts']['usd'].items()
                if k not in ('SalesRevenueNet','RevenueFromContractWithCustomerExcludingAssessedTax')}))
               for f in facts]
    return from_cache(facts,cfg['cik'],str(today))


def reconcile(series):
    """Keep a source ledger, never silently merge conflicting amounts."""
    buckets=defaultdict(lambda:defaultdict(list))
    conflicts=[]
    for q in series:
        for k,v in q['metrics'].items():
            buckets[q['start'],q['end']][k].append(v)
    out=[]
    for (start,end),fields in sorted(buckets.items(),key=lambda t:t[0][1],reverse=True):
        if out and end>=out[-1]['start']:
            conflicts.append(dict(start=start,end=end,reason='overlap'))
            continue
        metrics={}
        for k,options in fields.items():
            direct=[x for x in options if x['method']=='reported']
            if len({(x['value'],x['unit']) for x in options})>1:
                # Do not replace an explicit statement with a subtraction of
                # rounded figures. Keep even a small disagreement for review.
                rounding=(len(direct)==1 and direct[0]['unit']=='USD'
                          and all(x['unit']=='USD' and abs(x['value']-direct[0]['value'])<=1000
                                  and x['value']%1000==0 for x in options))
                conflicts.append(dict(start=start,end=end,metric=k,reason='reported_over_derived'
                                      if rounding else 'different_amounts',candidates=options))
                if not rounding:
                    continue
            pick=(direct or options)[0]
            metrics[k]=pick
        if not metrics:
            continue
        result=dict(start=start,end=end,metrics=metrics)
        if 'operating_income' in metrics and metrics.get('revenue',{}).get('value',0)>0:
            result['calculated_operating_margin_pct']=round(100*metrics['operating_income']['value']
                                                           /metrics['revenue']['value'],3)
        out.append(result)
        if len(out)==8:
            break
    return out, conflicts


def pack(periods):
    # A filing can support many metrics. Preserve source tags and every
    # operand of derived figures without repeating long SEC document URLs.
    refs=[]
    for p in periods:
        for metric in p['metrics'].values():
            for i,src in enumerate(metric['sources']):
                ref={k:src[k] for k in ('url','filed','accession') if k in src}
                if ref not in refs:
                    refs.append(ref)
                item=dict(ref=refs.index(ref),tag=src['tag'])
                if metric['method']=='derived':
                    item.update({k:src[k] for k in ('value','start','end')})
                metric['sources'][i]=item
    return refs


def consecutive(periods):
    count=0
    for i,p in enumerate(periods):
        if 'revenue' not in p['metrics'] or (i and iso(p['end'])+DAY!=iso(periods[i-1]['start'])):
            break
        count+=1
    return count


def build(rows, ir, as_of):
    today=iso(as_of)
    output={}
    for row in rows:
        name,key=row['name'],row['id']
        if key in output:
            raise ValueError('Duplicate employer')
        cfg=DIRECTORY.get(name)
        rec=output[key]=dict(name=name, website=row['website'],scope='separate_entity' if name in SEPARATE
            else 'unverified',quarters=[],sources=[],consecutive=0,ir_status='no_direct_match')
        if not cfg or cfg['website']!=row['website'] or row['cik'] not in (None,cfg['cik']):
            continue
        rec.update(scope='issuer' if cfg['cik'] else 'ir_only',cik=cfg['cik'],url=cfg['url'])
        live=ir.get(name,dict(status='not_run',documents=[],quarters=[]))
        rec['ir_status']=live['status']
        if live['documents']:
            for d in live['documents']:
                if not _safe(d['url'],cfg['hosts']):
                    raise ValueError('External IR link')
            rec['documents']=live['documents'][:6]
        # Automated prose is only a lead. It needs review for changed fiscal
        # calendars, adjustments, segment data and changes in consolidation.
        if live['quarters']:
            rec['review_only']=live['quarters'][:6]
        series=[baseline(r,cfg,today) for r in STATEMENTS if r['name']==name]
        series.extend(cached(row,cfg,today))
        periods,conflicts=reconcile(series)
        rec.update(quarters=periods,sources=pack(periods),consecutive=consecutive(periods),
                   conflicts=conflicts,upstream_status=row['sec_status'])
    if not output:
        raise ValueError('Missing roster')
    return output
