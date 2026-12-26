"""Public evidence only. Never reads or writes production forecasts."""
import csv
import gzip
import io
import json
import os
import re
import sys
import time
from collections import defaultdict
from datetime import date, timedelta
from decimal import Decimal
from urllib.request import Request, urlopen
from urllib.error import HTTPError

START = date(2022, 1, 1)
COUNTIES = {'06037', '06059'}
INDUSTRIES = {'31-33','42','48-49','51','52','53','54','55','56','62','71','72'}
CIKS = {
    'Edwards Lifesciences':1099800, 'Rivian':1874178, 'DoorDash':1792789,
    'Reddit':1713445, 'Rocket Lab':1819994, 'Veeva Systems':1393052,
    'The Trade Desk':1671933, 'Match Group':891103, 'ZipRecruiter':1617553,
    'Figma':1579878, 'FIGS':1846576, 'Rexford Industrial':1571283,
    'GoodRx':1809519, 'Viant Technology':1828791, 'AbbVie / Allergan Aesthetics':1551152,
}
TAGS = {'RevenueFromContractWithCustomerExcludingAssessedTax', 'Revenues',
        'SalesRevenueNet', 'NetIncomeLoss', 'ResearchAndDevelopmentExpense',
        'OperatingIncomeLoss'}
QWI = 'https://lehd.ces.census.gov/data/qwi/latest_release/ca/qwi_ca_sa_f_gc_ns_op_u.csv.gz'
USA = 'https://api.usaspending.gov/api/v2/search/spending_by_transaction/'


def quarter(d):
    return date(d.year, 1+3*((d.month-1)//3), 1)


def row(entity, period, dimension, facts):
    return dict(entity=entity, period=period.isoformat(), dimension=dimension, facts=facts)


def qcew(stream, county, period):
    for r in csv.DictReader(stream):
        if (r['area_fips'] != county or r['own_code'] != '5' or
                r['size_code'] != '0' or r['industry_code'] not in INDUSTRIES):
            continue
        if (int(r['year']), int(r['qtr'])) != (period.year, (period.month+2)//3):
            raise ValueError('wrong QCEW period')
        if r['disclosure_code'].strip():
            continue
        yield row(county, period, r['industry_code'],
                  dict(jobs_end=int(r['month3_emplvl']), weekly_wage_usd=int(r['avg_wkly_wage']),
                       establishments=int(r['qtrly_estabs'])))


def qwi(stream, stop):
    reader = csv.reader(stream)
    header = next(reader)
    idx = [header.index(k) for k in ('geography','industry','sex','agegrp','year','quarter',
                                      'ownercode','seasonadj','HirA','sHirA','Sep','sSep')]
    for line in reader:
        if line[idx[0]] not in COUNTIES:
            continue
        county, industry, sex, age, year, q, owner, adj, hires, hs, sep, ss = [line[i] for i in idx]
        if industry not in INDUSTRIES or (sex,age,owner,adj) != ('0','A00','A05','U'):
            continue
        d = date(int(year), 3*int(q)-2, 1)
        facts = {}
        if hs == '1' and hires.isdigit():
            facts['hires'] = int(hires)
        if ss == '1' and sep.isdigit():
            facts['separations'] = int(sep)
        if facts and START <= d < stop:
            yield row(county, d, industry, facts)


def sec(doc, employer, today):
    if int(doc['cik']) != CIKS[employer]:
        raise ValueError('issuer mismatch')
    groups = defaultdict(dict)
    for tag, spec in doc['facts']['us-gaap'].items():
        if tag not in TAGS:
            continue
        for r in spec['units'].get('USD', []):
            if r['form'] not in ('10-Q','10-K','10-Q/A','10-K/A') or not r.get('start'):
                continue
            start, end, filed = map(date.fromisoformat,(r['start'],r['end'],r['filed']))
            days = (end-start).days+1
            length = 'quarter' if 80 <= days <= 100 else 'annual' if 350 <= days <= 380 else None
            if not length or not START <= end <= filed <= today:
                continue
            facts = groups[start,end,filed,r['accn'],r['form'],length]
            if tag in facts and facts[tag] != r['val']:
                raise ValueError('conflicting XBRL facts')
            facts[tag] = r['val']
    for (start,end,filed,accn,form,length), facts in groups.items():
        yield row(employer,end,accn+'/'+str(start),dict(cik=doc['cik'],issuer=doc['entityName'],
                  start=str(start),filed=str(filed),form=form,duration=length,usd=facts))


def get(url, body=None):
    time.sleep(0.55)
    headers = {'User-Agent':'HydraStack research '+os.getenv('SEC_CONTACT','https://github.com/jacqueathon/Stella-Zhang')}
    if body:
        headers['Content-Type'] = 'application/json'
    return urlopen(Request(url,headers=headers,data=json.dumps(body).encode() if body else None),
                   timeout=180)


def legal(s):
    return re.sub('[^A-Z0-9]', '', s.upper())


# Employer -> recipient search, reviewed legal entity and federal recipient IDs.
RECIPIENTS = {
    'Anduril Industries': ('ANDURIL INDUSTRIES','ANDURIL INDUSTRIES INC',
                           {'JA9NV8H3L2T9','KC3CH2MSK7Q3','T7XMQQPLGTJ1'}),
    'SpaceX': ('SPACE EXPLORATION TECHNOLOGIES','SPACE EXPLORATION TECHNOLOGIES CORP',
               {'H5JUPMRB3KX6','C6M7C2FLKER5','F7SJGCR9K7M5'}),
    'Rocket Lab': ('ROCKET LAB USA','ROCKET LAB USA INC',{'EUXNBKLC23G1'}),
    'Relativity Space': ('RELATIVITY SPACE','RELATIVITY SPACE INC',{'PK4MD7YUCTF2'}),
    'True Anomaly': ('TRUE ANOMALY','TRUE ANOMALY INC',{'UJ6GX54JLLA8'}),
    'Edwards Lifesciences': ('EDWARDS LIFESCIENCES','EDWARDS LIFESCIENCES LLC',{'MR4FCKSNGRC1'}),
    'Scale AI': ('SCALE AI','SCALE AI INC',{'DHU2LMKSDQD9'}),
}


def transactions(employer, stop, fetch=get):
    search, name, ids = RECIPIENTS[employer]
    seen, data = set(), defaultdict(list)
    # A fixed page offset can duplicate or skip ties on busy action dates.
    # Re-fetch the entire oldest day of each non-final response.
    end = stop-timedelta(days=1)
    for _ in range(100):
        payload = dict(filters=dict(award_type_codes=list('ABCD'),recipient_search_text=[search],
                       time_period=[dict(start_date=str(START),end_date=str(end))]),
                       fields=['Award ID','Recipient Name','Action Date','Transaction Amount','Recipient UEI','Mod'],
                       sort='Action Date',order='desc',limit=100,page=1)
        with fetch(USA,payload) as response:
            obj = json.load(response,parse_float=Decimal)
        meta = obj['page_metadata']
        if meta['page'] != 1 or type(meta['hasNext']) is not bool:
            raise ValueError('pagination changed')
        dates = [date.fromisoformat(r['Action Date']) for r in obj['results']]
        if dates != sorted(dates,reverse=True) or (dates and not START <= dates[-1] <= dates[0] <= end):
            raise ValueError('unexpected transaction dates')
        if meta['hasNext'] and (not dates or dates[-1] == dates[0]):
            raise ValueError('too many actions on one day')
        for r in obj['results']:
            if meta['hasNext'] and date.fromisoformat(r['Action Date']) == dates[-1]:
                continue
            if r['Recipient UEI'] not in ids or legal(r['Recipient Name']) != legal(name):
                continue
            ident = (r['generated_internal_id'], r['Mod'])
            d = date.fromisoformat(r['Action Date'])
            if not ident[0] or ident[1] is None or ident in seen or not START <= d < stop:
                raise ValueError('unstable transaction page')
            seen.add(ident)
            amount = Decimal(r['Transaction Amount'])*100
            if not amount.is_finite() or amount != int(amount):
                raise ValueError('invalid amount')
            data[quarter(d),r['Recipient UEI']].append(int(amount))
        if not meta['hasNext']:
            break
        end = dates[-1]
    else:
        raise ValueError('incomplete transaction pages')
    for (q,uei), amounts in data.items():
        yield row(employer,q,uei,dict(transactions=len(amounts),
                  positive_cents=sum(x for x in amounts if x>0),
                  negative_cents=sum(x for x in amounts if x<0),net_cents=sum(amounts)))


def tasks(source, today):
    stop = quarter(today)
    if source == 'contracts':
        for firm in RECIPIENTS:
            yield firm, lambda f=firm: list(transactions(f,stop))
    elif source == 'sec':
        for firm,cik in CIKS.items():
            def read(f=firm, c=cik):
                with get(f'https://data.sec.gov/api/xbrl/companyfacts/CIK{c:010}.json') as res:
                    return list(sec(json.load(res),f,today))
            yield firm, read
    elif source == 'qwi':
        def read():
            with get(QWI) as res, gzip.GzipFile(fileobj=res) as z:
                return list(qwi(io.TextIOWrapper(z,encoding='utf-8-sig'),stop))
        yield 'California', read
    elif source == 'qcew':
        period = quarter(stop-timedelta(days=1))
        while period >= START:
            for county in sorted(COUNTIES):
                def read(c=county,p=period):
                    url = f'https://data.bls.gov/cew/data/api/{p.year}/{(p.month+2)//3}/area/{c}.csv'
                    with get(url) as res:
                        return list(qcew(io.TextIOWrapper(res,encoding='utf-8-sig'),c,p))
                yield f'{county}/{period}', read
            period = quarter(period-timedelta(days=1))
    else:
        raise ValueError('unknown provider')


def collect(source):
    failures = 0
    rows = []
    today = date.today()
    for label, read in tasks(source,today):
        try:
            chunk = read()
            if not chunk:
                raise ValueError('no eligible records')
            rows.extend(chunk)
        except Exception as exc:
            code = exc.code if isinstance(exc,HTTPError) else type(exc).__name__
            if source == 'qcew' and code == 404 and date.fromisoformat(label[6:]) > today-timedelta(days=360):
                print(label,'unreleased or unavailable')
                continue
            print(label,'skipped',code)
            failures += 1
            if code in (403,429):
                break
    if not rows or len({(r['entity'],r['period'],r['dimension']) for r in rows}) != len(rows):
        raise ValueError('empty or ambiguous provider')
    print(source,len(rows),'observations',failures,'failed tasks')
    with open('observations.json','w') as out:
        json.dump(rows,out,allow_nan=False)
    if failures:
        sys.exit(2)


if __name__ == '__main__':
    collect(sys.argv[1])
