"""Local reviewer calibration. Labels never enter the model prompt."""
import argparse
from collections import Counter
import random
from test_trial22 import examples
import trial22 as t

def main():
    p=argparse.ArgumentParser()
    p.add_argument('--reviewer')
    model=p.parse_args().reviewer
    rows=list(examples())
    random.Random(22).shuffle(rows)
    scores=Counter()
    for event,ctx,draft,expected in rows:
        if model:
            accepted=t.independent(model,event,ctx,draft)
        else:
            data=dict(event=event)
            if ctx:
                data.update(preferences=ctx,target=event['speakers'][ctx['speaker']])
            try:
                t.quality.review(t.pilot.request,t.pilot.LOCAL+'/api/generate',t.nightly.CHECKER,data,draft)
                accepted=True
            except ValueError as exc:
                if not str(exc).startswith('Review failed'):
                    raise
                accepted=False
        scores[expected or 'valid','accepted' if accepted else 'rejected']+=1
    for k,n in sorted(scores.items()):
        print(*k,n)
    print('False approvals out of 32:',sum(n for (label,state),n in scores.items() if label!='valid' and state=='accepted'))
    print('Valid controls rejected out of 16:',scores['valid','rejected'])

if __name__=='__main__':
    main()
