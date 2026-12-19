"""Offline forecasts. No publication or database writes. Python 3.10+, sklearn, numpy."""
import csv,json,sys
from pathlib import Path
from collections import Counter,defaultdict
import numpy as np
from sklearn.linear_model import LogisticRegression

def examples(events,origin,h):
    # Use only employer/function pairs observed before the forecast date.
    counts=Counter((c,r,t) for c,r,t in events if t<=origin)
    totals=Counter()
    for (c,r,t),n in counts.items():totals[c,t]+=n
    target=origin+h
    for c,r in sorted({(c,r) for c,r,t in counts}):
        values=[counts[c,r,t] for t in range(max(0,origin-3),origin+1)]
        seasonal=[counts[c,r,t] for t in range(target%4,origin+1,4)]
        history=[t for a,b,t in counts if a==c and b==r]
        features=[np.log1p(sum(values)),sum(x>0 for x in values),int(values[-1]>0),
                  origin-max(history),np.log1p(sum(totals[c,t] for t in range(max(0,origin-3),origin+1))),
                  int(bool(seasonal)),np.log1p(sum(seasonal)),h]
        features+=[int(target%4==j) for j in range(4)]+[int(r==j) for j in range(24)]
        yield c,r,features

def fit(events,origin):
    prior=[e for e in events if e[2]<=origin]
    hits=set(prior)
    model=LogisticRegression(C=.25,max_iter=1000)
    x=[];y=[]
    for a in range(1,origin):
        for h in range(1,min(4,origin-a)+1):
            for c,r,v in examples(prior,a,h):
                x.append(v);y.append(int((c,r,a+h) in hits))
    model.fit(x,y)
    return model,float(np.mean(y)),len(y)

def predict(events,origin,h,model):
    rows=list(examples(events,origin,h))
    probs=model.predict_proba([v for c,r,v in rows])[:,1]
    return {(c,r):float(p) for (c,r,v),p in zip(rows,probs)}

def metrics(rows):
    y=np.array([a[3] for a in rows])
    p=np.array([a[4] for a in rows])
    b=np.array([a[5] for a in rows])
    diff=(b-y)**2-(p-y)**2
    groups=defaultdict(list)
    for row,d in zip(rows,diff):groups[row[0]].append(d)
    blocks=np.array([[sum(v),len(v)] for v in groups.values()])
    rng=np.random.default_rng(57)
    samples=blocks[rng.integers(len(blocks),size=(2000,len(blocks)))].sum(axis=1)
    return dict(n=len(rows),employers=len(groups),hits=int(y.sum()),rate=y.mean(),mean_prediction=p.mean(),
         brier=np.mean((p-y)**2),constant_brier=np.mean((b-y)**2),always_no_brier=y.mean(),
         improvement_interval=np.quantile(samples[:,0]/samples[:,1],[.025,.975]).tolist())

def main(panel,out):
    events=[tuple(e) for e in panel['events']]
    tracked=panel['tracked'];labels=panel['labels']
    model,base,n=fit(events,7)
    hits=set(events)
    rows=[]
    for h in (1,2,3):
        for (c,r),p in predict(events,7,h,model).items():
            rows.append((c,r,h,int((c,r,7+h) in hits),p,base))
    report={'target':'another local early-career archive record','training_through':'2025 Q4',
            'training_examples':n,'baseline':base,'all':metrics(rows)}
    for h in (1,2,3):report['Q'+str(h)]=metrics([a for a in rows if a[2]==h])
    sub=[a for a in rows if a[0] in tracked]
    if sub:report['current_feed_subset']=metrics(sub)
    report['reliability']=[]
    for lo,hi in [(0,.1),(.1,.25),(.25,.5),(.5,1.01)]:
        s=[a for a in rows if lo<=a[4]<hi]
        if s:report['reliability'].append([lo,min(1,hi),len(s),float(np.mean([a[4] for a in s])),float(np.mean([a[3] for a in s]))])
    # Retrain using the explicitly partial December snapshot for supervised research only.
    research,_,_=fit(events,11)
    forecasts=[predict(events,11,h,research) for h in range(1,5)]
    with (out/'archive-research.csv').open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f)
        w.writerow(['Employer','Function','Evidence status']+['2027 Q'+str(i)+' archive proxy only' for i in range(1,5)])
        for c,name in sorted(tracked.items()):
            for r,label in enumerate(labels):
                found=(c,r) in forecasts[0]
                w.writerow([name,label,'Exploratory only' if found else 'No prior match']+
                    [round(m[c,r],4) if found else '' for m in forecasts])
    report['eligible_pairs']=sum(c in tracked for c,r in forecasts[0])
    report['eligible_employers']=len({c for c,r in forecasts[0] if c in tracked})
    report['public_ratings']=0
    (out/'validation.json').write_text(json.dumps(report,indent=2))
if __name__=='__main__':main(json.loads(Path(sys.argv[1]).read_text()),Path(sys.argv[2]))
