"""Private rolling backtest of the actual tracked-board event. Never merges archive data."""
import json,sys
from collections import defaultdict,Counter
from pathlib import Path
import numpy as np
from sklearn.linear_model import LogisticRegression
from quarterly import metrics

def samples(data,origin,horizon):
    # Require consecutive history from a single collector, including real quiet quarters.
    series=defaultdict(dict)
    for row in data:
        if row['covered'] and row['q']<=origin:
            dest=series[row['series']]
            if row['q'] in dest:raise ValueError('Duplicate quarter')
            dest[row['q']]=Counter(row['roles'])
    for key,history in series.items():
        quarters=range(origin-3,origin+1)
        if not all(q in history for q in quarters):continue
        for i in range(24):
            y=[history[q][i] for q in quarters]
            yield key,i,[np.log1p(sum(y)),sum(t>0 for t in y),np.log1p(y[-1]),
               np.log1p(y[horizon-1]),np.log1p(sum(sum(history[q].values()) for q in quarters)),
               horizon]+[int((origin+horizon)%4==k) for k in range(4)]+[int(i==k) for k in range(24)]

def evaluate(panel,target_year):
    rows=panel['panel']
    start=target_year*4
    usable=[r for r in rows if r['covered'] and r['q']<start]
    actual={(r['series'],r['q']):set(r['roles']) for r in usable}
    audit=dict(covered=len(usable),series=len(set(r['series'] for r in rows)),
        incomplete=sum(not r['covered'] for r in rows),unclassified=sum(r['unclassified'] for r in rows),
        target='First observed local ad ID with a matching function title',year=target_year,
        public_ratings=0,shadow=[],backtest={})
    if not usable:return audit
    training=[];scores=[]
    for origin in range(min(t for _,t in actual)+3,start):
        past=[e for e in training if e[0]<=origin]
        model=None
        if len(set(e[2] for e in past))==2:
            model=LogisticRegression(C=.25,max_iter=1000).fit([e[1] for e in past],[e[2] for e in past])
            base=float(np.mean([e[2] for e in past]))
        for h in range(1,5):
            batch=list(samples(usable,origin,h))
            if not batch:continue
            probs=model.predict_proba([e[2] for e in batch])[:,1] if model else [None]*len(batch)
            for (s,i,x),p in zip(batch,probs):
                target=origin+h
                if (s,target) in actual:
                    y=int(i in actual[s,target])
                    training.append((target,x,y))
                    if p is not None:scores.append((s,i,h,y,float(p),base))
                if p is not None and origin==start-1:
                    audit['shadow'].append(dict(series=s,role=panel['labels'][i],quarter=h,probability=float(p)))
    for h in range(1,5):
        subset=[r for r in scores if r[2]==h]
        if subset:audit['backtest'][h]=metrics(subset)
    return audit
if __name__=='__main__':
    print(json.dumps(evaluate(json.loads(Path(sys.argv[1]).read_text()),int(sys.argv[2])),indent=2))
