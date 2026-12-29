"""Offline practice run: the real drafting tool on the 16 public programme cases. No uploads or queues.

Saves practice-report.txt with every attempt. Score the drafts before reading the reasons.
"""
from collections import Counter
import json
import re
from pathlib import Path
import sys
import time

import trial22 as t


def cases():
    raw=(t.HERE.parent/'network-lab'/'fixture.sql').read_text(encoding='utf8')
    for row in json.loads(raw.split('$events$')[1]):
        for kind,ctx in (('shared',None),('personal',row['ctx'])):
            yield row['event']['id']+'_'+kind,row['event'],ctx


def repeats(questions):
    """How often the drafts share one question pattern. Lower is better. Programme wording also counts."""
    count=Counter()
    for question in questions:
        words=re.findall(r"[a-z']+",question.lower())
        count.update({' '.join(words[i:i+3]) for i in range(len(words)-2)})
    phrase,n=min(count.items(),key=lambda x:(-x[1],x[0])) if count else ('none',0)
    obstacles=sum('obstacle' in q.lower() for q in questions)
    return f'VARIETY most repeated words "{phrase}" in {n}/{len(questions)} questions, "obstacle" in {obstacles}/{len(questions)}'


def main(path=Path('practice-report.txt')):
    writer,checker=(t.pilot.installed(m).removeprefix('sha256:')[:12] for m in (t.nightly.MODEL,t.checker.MODEL))
    began=time.monotonic()
    lines=[f'Practice run | writer {t.nightly.MODEL} {writer} | checker {t.checker.MODEL} {checker} | rules, checker and up to 3 tries']
    seen=[]
    original=t.nightly.generate
    request=t.pilot.request
    raw=[]

    def keep(*args,**kwargs):
        reply=request(*args,**kwargs)
        raw.append(reply.get('response'))
        return reply

    def record(event,ctx,attempt,feedback,**options):
        row=dict(draft=None,why=None)
        seen.append(row)
        raw.clear()
        try:
            row['draft']=original(event,ctx,attempt,feedback,**options)
        except Exception as exc:
            row['why']=str(exc) if type(exc) is ValueError else type(exc).__name__
            row['draft']=raw[0] if raw else None
            raise
        return row['draft']
    screen=t.screen

    def judged(event,ctx,draft):
        problem=screen(event,ctx,draft)
        if problem:
            seen[-1]['why']=' '.join(problem).strip()
        return problem
    t.nightly.generate,t.screen,t.pilot.request=record,judged,keep
    totals,reasons,questions=Counter(),Counter(),[]
    try:
        for name,event,ctx in cases():
            seen.clear()
            start=time.monotonic()
            draft,tries,_=t.make(dict(event=event,context=ctx),None)
            kind='personal' if ctx else 'shared'
            totals[kind]+=1
            totals[kind+' accepted']+=bool(draft)
            totals['first try']+=bool(draft) and tries==1
            if draft:
                questions.append(draft['question'])
            lines.append(f"\n{name} | {'ACCEPTED' if draft else 'WITHHELD'} | tries {tries} | {time.monotonic()-start:.1f}s | {json.dumps(ctx)}")
            for i,row in enumerate(seen,1):
                lines.append(f"  try {i}: {row['why'] or 'accepted'}")
                lines.append('    '+json.dumps(row['draft'],ensure_ascii=False))
                if row['why']:
                    reasons[row['why'].split()[0].rstrip('.:')]+=1
            print('.',end='',flush=True)
    finally:
        t.nightly.generate,t.screen,t.pilot.request=original,screen,request
    done=totals['shared accepted']+totals['personal accepted']
    lines.append(f"\nSUMMARY accepted {done}/16, shared {totals['shared accepted']}/{totals['shared']}, "
                 f"personal {totals['personal accepted']}/{totals['personal']}, first try {totals['first try']}, {(time.monotonic()-began)/60:.1f} minutes in all")
    lines.append(repeats(questions))
    lines.append('Reasons, every failed try: '+', '.join(f'{k} {n}' for k,n in reasons.most_common()))
    path.write_text('\n'.join(lines)+'\n',encoding='utf-8')
    print('\nSaved',path.name)


if __name__=='__main__':
    try:
        main()
    except OSError as exc:
        sys.exit('Stopped: '+type(exc).__name__+'. Check that Ollama is running.')
