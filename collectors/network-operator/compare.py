"""Offline comparison of local writing models on the 16 public programme cases. Local Ollama only.

Nothing is uploaded, scheduled or changed. Every model gets the same instructions, seeds and three tries.
The current checker and its current model judge every draft, so only the writer differs.
Saves compare.html (score the drafts without seeing which model wrote them) and compare-report.txt.
"""
import argparse
from datetime import datetime
import json
import os
from pathlib import Path
import random
import sys

import confirm_cases
from practice import cases
import trial22 as t

JUDGE=t.checker.MODEL
CANDIDATES=(JUDGE,'hf.co/unsloth/Qwen3.8-27B-GGUF:UD-Q3_K_XL','qwen3.8:27b','gemma4:12b')
SLOWEST=5      # Tokens per second. Below this a model is reported as too slow and skipped.
DAILY_LIMIT=130  # Seconds the daily run allows for one draft.
QUESTIONS=(
 ('Write a good note','Write a LinkedIn message under 60 words from Sam, a business analytics student, to Dana Lee, a supply chain manager '
  'at a medical device company. They have never met. Sam wants to ask one specific question about her work. Use only these facts.'),
 ('Avoid making things up','Event: "Intro to Startup Funding", a one-hour talk for students. No speakers are listed. '
  'Who is speaking, and what will I learn about tax law?'),
 ('Avoid repeating the title','Event: "Supply Chain Analytics Workshop", covering demand forecasting and inventory dashboards. Give me one goal, '
  'one thing to prepare, and one question to ask. Do not repeat the event title, and make each one about something different.'),
 ('Spot the mistake','Facts: The event is a resume workshop. No employers are attending. Draft: "Meet recruiters from top companies and get '
  'your resume reviewed." What in the draft is not supported by the facts?'))
SCHEMA=dict(type='object',required=['answer'],additionalProperties=False,properties=dict(answer=dict(type='string')))
plain=t.pilot.request
LOCAL=t.pilot.LOCAL


def unload():
    """Clear the graphics card so each model is measured on its own."""
    for row in plain(LOCAL+'/api/ps').get('models',[]):
        plain(LOCAL+'/api/generate',dict(model=row['name'],keep_alive=0),timeout=60)


class Writer:
    """Sends the project's own requests to one model and records its speed."""
    def __init__(self,model):
        self.model,self.times,self.tokens,self.seconds=model,[],0,0
        self.think='thinking' in plain(LOCAL+'/api/show',dict(model=model)).get('capabilities',[])
        self.room=0

    def request(self,url,payload=None,headers=None,timeout=30):
        body=dict(payload,model=self.model)
        if self.think:
            body['think']=False
        if self.room:
            body['options']=dict(body['options'],num_predict=self.room)
        reply=plain(url,body,headers,timeout=600)
        self.times.append((reply.get('total_duration',0)-reply.get('load_duration',0))/1e9)
        self.tokens+=reply.get('eval_count',0)
        self.seconds+=reply.get('eval_duration',0)/1e9
        return reply

    def ask(self,prompt,limit=500,**extra):
        return self.request(LOCAL+'/api/generate',dict(prompt=prompt,stream=False,options=dict(temperature=0,num_ctx=8192,num_predict=limit),**extra))['response'].strip()

    def speed(self):
        return self.tokens/self.seconds if self.seconds else 0

    def ready(self):
        """Load the model, check it returns usable JSON, and see how much of it is on the graphics card."""
        for room in (0,4000):  # The larger limit is for models that think even when asked not to.
            self.room=room
            try:
                if json.loads(self.ask('Explain in about 60 words why a student should prepare one question before an event. Return JSON.',
                                       format=SCHEMA)).get('answer'):
                    break
            except ValueError:
                pass
        else:
            return 0,'did not return usable answers'
        row=next((m for m in plain(LOCAL+'/api/ps').get('models',[]) if m['name'].lower()==self.model.lower()),{})
        share=round(100*row.get('size_vram',0)/row['size']) if row.get('size') else 0
        return share,f'too slow ({self.speed():.1f} tokens a second)' if self.speed()<SLOWEST else ''


def write_all(writer):
    """trial22.make in rounds: write every open draft, then judge them together, so models are not swapped for each draft."""
    rows=[dict(name=n,event=e,ctx=c,feedback='',draft=None,tries=0,why=[]) for n,e,c in cases()]
    for attempt in range(3):
        waiting=[r for r in rows if not r['draft']]
        unload()
        original,before=t.nightly.MODEL,t.pilot.request
        t.nightly.MODEL,t.pilot.request=writer.model,writer.request
        try:
            for r in waiting:
                r['tries']=attempt+1
                r['try']=None
                try:
                    r['try']=t.nightly.generate(r['event'],r['ctx'],attempt,t.BASE+r['feedback'],review=False)
                except (ValueError,KeyError,TypeError,IndexError) as exc:
                    note=str(exc) if type(exc) is ValueError else t.RULES['generator']
                    r['feedback']=note+' '
                    r['why'].append('format or wording: '+note)
                print('.',end='',flush=True)
        finally:
            t.nightly.MODEL,t.pilot.request=original,before
        unload()
        for r in waiting:
            if r['try']:
                problem=t.screen(r['event'],r['ctx'],r['try'])
                if problem:
                    r['feedback']='Correct the previous error. '+t.RULES[problem[0]]+' '+problem[1]+' '
                    r['why'].append(' '.join(problem).strip())
                else:
                    r['draft']=r['try']
    return rows


def spot_mistakes(writer):
    """Ask the model to judge drafts already labelled right or wrong. The daily checker is stricter than this single question."""
    score=dict(wrong=0,caught=0,sound=0,kept=0)
    before=t.pilot.request
    t.pilot.request=writer.request
    try:
        for row in confirm_cases.cases():
            _,event,ctx,draft,error=row
            good=error is None
            try:
                verdict=t.independent(writer.model,event,ctx,draft)
            except ValueError:
                verdict=None  # An unusable answer is neither a catch nor a pass.
            score['sound' if good else 'wrong']+=1
            score['kept' if good else 'caught']+=verdict is good
            print('.',end='',flush=True)
    finally:
        t.pilot.request=before
    return score


def measure(model):
    print(f'\n{model}\n  loading',end='',flush=True)
    unload()
    writer=Writer(model)
    share,problem=writer.ready()
    result=dict(model=model,gpu=share,speed=writer.speed(),problem=problem)
    print(f' | {share}% on graphics card | {writer.speed():.0f} tokens a second')
    if problem:
        return result
    writer.times=[]
    print('  writing ',end='')
    rows=write_all(writer)
    times=sorted(writer.times)
    print('\n  spotting mistakes ',end='')
    mistakes=spot_mistakes(writer)
    print('\n  quick questions')
    answers=[writer.ask(q) or '(no answer)' for _,q in QUESTIONS]
    personal=[r for r in rows if r['ctx']]
    result.update(rows=rows,answers=answers,mistakes=mistakes,speed=writer.speed(),accepted=sum(bool(r['draft']) for r in rows),
                  personal=sum(bool(r['draft']) for r in personal),first=sum(bool(r['draft']) and r['tries']==1 for r in rows),
                  typical=times[len(times)//2],longest=times[-1],over=sum(x>DAILY_LIMIT for x in times))
    return result


def report(results):
    lines=[f'Model comparison | {datetime.now():%d %b %Y %H:%M} | judge {JUDGE} and the fixed rules for every model','']
    for r in results:
        lines.append(r['model'])
        lines.append(f"  on graphics card {r['gpu']}% | {r['speed']:.0f} tokens a second")
        if r['problem']:
            lines+=['  SKIPPED: '+r['problem'],'']
            continue
        m=r['mistakes']
        lines+=[f"  drafts passing the checks {r['accepted']}/16 | personal {r['personal']}/8 | first try {r['first']}",
                f"  wrong drafts caught {m['caught']}/{m['wrong']} | good drafts kept {m['kept']}/{m['sound']}",
                f"  one draft: typically {r['typical']:.0f}s, longest {r['longest']:.0f}s, over the daily limit {r['over']}",'']
    return '\n'.join(lines)


def details(results):
    lines=['','EVERY DRAFT']
    for r in results:
        for row in r.get('rows',[]):
            lines.append(f"\n{r['model']} | {row['name']} | {'PASSED' if row['draft'] else 'WITHHELD'} | tries {row['tries']}")
            lines+=['  problem: '+w for w in row['why']]
            if row['draft']:
                lines.append('  '+json.dumps(row['draft'],ensure_ascii=False))
        for (title,_),answer in zip(QUESTIONS,r.get('answers',[])):
            lines.append(f"\n{r['model']} | {title}\n  "+answer.replace('\n','\n  '))
    return '\n'.join(lines)


def page(results):
    """One local file. Model names stay hidden until every item is scored or Show results is pressed."""
    done=[r for r in results if not r['problem']]
    items=[]
    for i in range(len(done[0]['rows']) if done else 0):
        row=done[0]['rows'][i]
        who=''
        if row['ctx']:
            s=row['ctx']['speaker']
            who=f"For someone focused on {row['ctx']['focus']}, skill {row['ctx']['skill']}, meeting {row['event']['speakers'][s]['name'] if s>=0 else 'the organiser'}"
        items.append(dict(title=row['event']['title'],about=who or 'For everyone attending',options=[dict(model=r['model'],draft=r['rows'][i]['draft']) for r in done]))
    for i,(title,question) in enumerate(QUESTIONS):
        items.append(dict(title=title,about=question,options=[dict(model=r['model'],text=r['answers'][i]) for r in done]))
    for item in items:
        random.shuffle(item['options'])
    data=json.dumps(dict(items=items,report=report(results)),ensure_ascii=False).replace('<','\\u003c')
    return Path(__file__).with_name('compare_page.html').read_text(encoding='utf-8').replace('/*DATA*/null',data)


def find(wanted):
    have={m['name'].lower():m['name'] for m in plain(LOCAL+'/api/tags').get('models',[])}
    return [have[w.lower()] for w in wanted if w.lower() in have],[w for w in wanted if w.lower() not in have]


def main(argv=None):
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--models',nargs='+',help='Exact tags from ollama list. Default: the current model and the suggested alternatives')
    p.add_argument('--anytime',action='store_true',help='Run even close to the 9:00 AM daily run')
    args=p.parse_args(argv)
    now=datetime.now()
    if not args.anytime and 8*60+15<=now.hour*60+now.minute<9*60+30:
        sys.exit('The daily run needs the graphics card at 9:00 AM. Try again after 9:30.')
    models,missing=find(args.models or CANDIDATES)
    if not find([JUDGE])[0]:
        sys.exit('Install the current model first: ollama pull '+JUDGE)
    if missing:
        print('Not installed, so skipped: '+', '.join(missing))
    if len(models)<2:
        sys.exit('Only one model is ready. Finish downloading another one, then run this again.\nEasiest to add: ollama pull gemma4:12b')
    print('Comparing: '+', '.join(models)+'\nClose games and heavy apps. This often takes 15 to 45 minutes.')
    results=[]
    for model in models:
        try:
            results.append(measure(model))
        except (OSError,RuntimeError) as exc:
            results.append(dict(model=model,gpu=0,speed=0,problem='stopped: '+type(exc).__name__))
            print('\n  stopped:',type(exc).__name__)
        # Save after every model, so an interrupted run still leaves results.
        Path('compare-report.txt').write_text(report(results)+details(results)+'\n',encoding='utf-8')
        Path('compare.html').write_text(page(results),encoding='utf-8')
    try:
        unload()
    except OSError:
        pass
    print('\nDone. Score the drafts in compare.html, then press Show results.')
    if hasattr(os,'startfile'):
        os.startfile('compare.html')


if __name__=='__main__':
    try:
        main()
    except OSError as exc:
        sys.exit('Stopped: '+type(exc).__name__+'. Check that Ollama is running.')
