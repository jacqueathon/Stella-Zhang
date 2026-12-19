"""Private company-level forecast. No publication. Python 3.10+, scikit-learn."""
from collections import Counter,defaultdict
from statistics import median
from math import ceil,log1p
from pathlib import Path
import json,sys

def stats(roles):
    return len(roles),sum(n>=2 for n in Counter(roles).values())

def wave(prior,current):
    if len(prior)!=4 or current is None or any(q is None for q in prior):
        return None
    volume,breadth=stats(current)
    usual=median(len(q) for q in prior)
    return int(volume>=max(10,ceil(1.25*usual)) and breadth>=3)

def panel(rows):
    series=defaultdict(dict)
    for row in rows:
        timeline=series[row['series']]
        q=row['q']
        if q in timeline:raise ValueError('Repeated source and quarter')
        roles=row['roles']
        if any(type(i)!=int or not 0<=i<24 for i in roles):raise ValueError('Invalid function')
        timeline[q]=roles if row['covered'] is True and row['unclassified']==0 else None
    return series

def window(t,end):
    return [t.get(i) for i in range(end-3,end+1)]

def features(t,origin,h):
    history=window(t,origin)
    if None in history:return None
    volumes,breadths=zip(*(stats(r) for r in history))
    season=h-1
    return [log1p(median(volumes)),log1p(volumes[-1]),log1p(volumes[season]),
            median(breadths),breadths[-1],breadths[season],h]+[
            int((origin+h)%4==i) for i in range(4)]

def evaluate(series,year):
    from sklearn.linear_model import LogisticRegression
    end=year*4-1
    start=min((q for t in series.values() for q in t if q<=end),default=end)
    past=[];scored=[];drafts=[]
    for origin in range(start+3,end+1):
        # Multi-step labels can enter training only after their own target quarter closes.
        train=[r for r in past if r[0]<=origin]
        model=None
        if len({r[2] for r in train})==2:
            model=LogisticRegression(C=.25,max_iter=1000).fit([r[1] for r in train],[r[2] for r in train])
            baseline=sum(r[2] for r in train)/len(train)
        for h in range(1,5):
            target=origin+h
            candidates=[(key,features(t,origin,h)) for key,t in series.items()]
            batch=[(key,x) for key,x in candidates if x is not None]
            if not batch:continue
            predictions=model.predict_proba([x for _,x in batch])[:,1] if model else [None]*len(batch)
            for (key,x),p in zip(batch,predictions):
                if origin==end and p is not None:
                    drafts.append(dict(series=key,quarter=h,probability=float(p)))
                if target>end:continue
                t=series[key]
                y=wave(window(t,target-1),t.get(target))
                if y is None:continue
                past.append((target,x,y))
                if p is not None:scored.append((h,y,float(p),baseline))
    report={'target':'local-wave-v1','year':year,'series':len(series),'eligible_windows':sum(None not in window(t,end) for t in series.values()),
            'unique_outcomes':sum(wave(window(t,q-1),t[q]) is not None for t in series.values() for q in t if q<=end),
            'positive_outcomes':sum(wave(window(t,q-1),t[q])==1 for t in series.values() for q in t if q<=end),
            'tests':{},'private_only':drafts,'published':False}
    for h in range(1,5):
        rows=[r for r in scored if r[0]==h]
        if rows:report['tests'][h]=dict(n=len(rows),positives=sum(y for _,y,_,_ in rows),
            brier=sum((p-y)**2 for _,y,p,_ in rows)/len(rows),
            baseline=sum((b-y)**2 for _,y,_,b in rows)/len(rows))
    return report

if __name__=='__main__':
    data=json.loads(Path(sys.argv[1]).read_text())
    print(json.dumps(evaluate(panel(data['panel']),int(sys.argv[2])),indent=2))
