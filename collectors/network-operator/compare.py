"""Offline comparison of local writing models on the 16 public programme cases. Local models only.

The current model runs in Ollama, as it does each day. New models run in LM Studio. Nothing is uploaded, scheduled or changed. Every model gets the same instructions, seeds and three tries.
The current checker and its current model judge every draft, so only the writer differs.
Saves compare.html (score the drafts without seeing which model wrote them) and compare-report.txt.
"""
import argparse
from datetime import datetime
import json
import os
from pathlib import Path
import random
import re
import sys
import time

import confirm_cases
from practice import cases
import trial22 as t
from urllib.error import HTTPError

JUDGE=t.checker.MODEL
OLLAMA=(JUDGE,t.nightly.NEW_WRITER)
STUDIO=('google/gemma-4-12b','qwen/qwen3.5-9b','openai/gpt-oss-20b')
# Compared only when also downloaded: the current model in LM Studio shows whether changing program alone matters.
OPTIONAL='qwen2.5-14b-instruct'
CONTEXT=8192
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
VERDICT=dict(type='object',required=['accept'],additionalProperties=False,properties=dict(accept=dict(type='boolean')))
SCHEMA=dict(type='object',required=['answer'],additionalProperties=False,properties=dict(answer=dict(type='string')))
plain=t.pilot.request
LOCAL=t.pilot.LOCAL
LM='http://127.0.0.1:1234'
studio_on=False


def unload():
    """Clear the graphics card so each model is measured on its own."""
    for row in plain(LOCAL+'/api/ps').get('models',[]):
        plain(LOCAL+'/api/generate',dict(model=row['name'],keep_alive=0),timeout=60)
    if studio_on:
        for row in studio_models():
            for copy in row.get('loaded_instances',[]):
                plain(LM+'/api/v1/models/unload',dict(instance_id=copy['id']),timeout=60)


def studio_models():
    return [m for m in plain(LM+'/api/v1/models').get('models',[]) if m.get('type','llm')=='llm']


class Writer:
    """Sends the project's own requests to one model and records its speed."""
    # Some models think even when asked not to, or cannot stop. The extra room lets them finish.
    SETTINGS=((False,0),('low',4000),(None,4000))

    def __init__(self,model):
        self.model,self.times,self.tokens,self.seconds=model,[],0,0
        self.label=model
        if 'thinking' not in plain(LOCAL+'/api/show',dict(model=model)).get('capabilities',[]):
            self.SETTINGS=((None,0),)
        self.think,self.room=self.SETTINGS[0]

    def load(self):
        """Ollama loads a model on its first request."""

    def request(self,url,payload=None,headers=None,timeout=30):
        body=dict(payload,model=self.model)
        if self.think is not None:
            body['think']=self.think
        if self.room:
            body['options']=dict(body['options'],num_predict=self.room)
        reply=plain(url,body,headers,timeout=600)
        self.times.append((reply.get('total_duration',0)-reply.get('load_duration',0))/1e9)
        self.tokens+=reply.get('eval_count',0)
        self.seconds+=reply.get('eval_duration',0)/1e9
        if payload.get('format') and not reply['response'].strip():
            reply['response']=reply.get('thinking') or ''  # Finished JSON sometimes arrives as thinking.
        return reply

    def ask(self,prompt,limit=500,**extra):
        return self.request(LOCAL+'/api/generate',dict(prompt=prompt,stream=False,options=dict(temperature=0,num_ctx=8192,num_predict=limit),**extra))['response'].strip()

    def speed(self):
        return self.tokens/self.seconds if self.seconds else 0

    def usable(self):
        """Try each thinking setting and keep the first that gives usable JSON and a plain answer."""
        for setting,self.room in self.SETTINGS:
            self.choose(setting)
            self.times,self.tokens,self.seconds=[],0,0
            try:
                answer=json.loads(self.ask('Explain in about 60 words why a student should prepare one question before an event. Return JSON.',format=SCHEMA))
                if answer.get('answer') and self.ask('Name one use of a notebook.'):
                    return True
            except (ValueError,AttributeError):
                pass
            except HTTPError as exc:
                if exc.code!=400:  # 400 means this model does not accept the setting.
                    raise
        return False

    def slow(self):
        return f'too slow ({self.speed():.1f} tokens a second)' if self.speed()<SLOWEST else ''

    def choose(self,setting):
        self.think=setting

    def ready(self):
        """Load the model, check its answers, and see how much of it is on the graphics card."""
        if not self.usable():
            return 0,'did not return usable answers'
        row=next((m for m in plain(LOCAL+'/api/ps').get('models',[]) if m['name'].lower()==self.model.lower()),{})
        share=round(100*row.get('size_vram',0)/row['size']) if row.get('size') else 0
        return share,self.slow()


class StudioWriter(Writer):
    """The same requests, translated for LM Studio."""
    SETTINGS=(('none',0),('low',4000),(None,4000))

    def __init__(self,model):
        self.model,self.times,self.tokens,self.seconds=model,[],0,0
        self.label=model+' (LM Studio)'
        self.effort,self.room=self.SETTINGS[0]

    def load(self):
        plain(LM+'/api/v1/models/load',dict(model=self.model,context_length=CONTEXT),timeout=300)

    def request(self,url,payload=None,headers=None,timeout=30):
        options=payload['options']
        body=dict(model=self.model,messages=[dict(role='user',content=payload['prompt'])],stream=False,
                  temperature=options['temperature'],max_tokens=options['num_predict']+self.room)
        if 'seed' in options:
            body['seed']=options['seed']
        if self.effort:
            body['reasoning_effort']=self.effort
        wanted=payload.get('format')
        if wanted:
            schema=wanted if isinstance(wanted,dict) else VERDICT  # The only plain JSON request sent here is the verdict.
            body['response_format']=dict(type='json_schema',json_schema=dict(name='reply',strict=True,schema=schema))
        start=time.monotonic()
        reply=plain(LM+'/v1/chat/completions',body,timeout=600)
        taken=time.monotonic()-start
        message=reply['choices'][0]['message']
        text=re.sub(r'<think>.*?</think>','',message.get('content') or '',flags=re.S).strip()
        if wanted and not text:
            # Some versions return the finished JSON as thinking. json.loads still rejects real thinking.
            text=(message.get('reasoning_content') or message.get('reasoning') or '').strip()
        self.times.append(taken)
        self.tokens+=reply.get('usage',{}).get('completion_tokens',0)
        self.seconds+=taken
        return dict(response=text)

    def choose(self,setting):
        self.effort=setting

    def ready(self):
        self.load()
        return (None,self.slow()) if self.usable() else (None,'did not return usable answers')


def write_all(writer):
    """trial22.make in rounds: write every open draft, then judge them together, so models are not swapped for each draft."""
    rows=[dict(name=n,event=e,ctx=c,feedback='',draft=None,tries=0,why=[]) for n,e,c in cases()]
    for attempt in range(3):
        waiting=[r for r in rows if not r['draft']]
        unload()
        writer.load()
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


def measure(model,kind=Writer):
    print(f'\n{model}\n  loading',end='',flush=True)
    unload()
    writer=kind(model)
    share,problem=writer.ready()
    result=dict(model=writer.label,gpu=share,speed=writer.speed(),problem=problem)
    print(f' | {where(share)} | {writer.speed():.0f} tokens a second')
    if problem:
        return result
    writer.times=[]
    print('  writing ',end='')
    rows=write_all(writer)
    times=sorted(writer.times)
    print('\n  spotting mistakes ',end='')
    unload()
    writer.load()
    mistakes=spot_mistakes(writer)
    print('\n  quick questions')
    answers=[writer.ask(q) or '(no answer)' for _,q in QUESTIONS]
    personal=[r for r in rows if r['ctx']]
    result.update(rows=rows,answers=answers,mistakes=mistakes,speed=writer.speed(),accepted=sum(bool(r['draft']) for r in rows),
                  personal=sum(bool(r['draft']) for r in personal),first=sum(bool(r['draft']) and r['tries']==1 for r in rows),
                  typical=times[len(times)//2],longest=times[-1],over=sum(x>DAILY_LIMIT for x in times))
    return result


def where(share):
    # LM Studio does not report this. A low speed is the sign that a model spills into normal memory.
    return 'LM Studio' if share is None else f'{share}% on graphics card'


def report(results):
    lines=[f'Model comparison | {datetime.now():%d %b %Y %H:%M} | judge {JUDGE} and the fixed rules for every model','']
    for r in results:
        lines.append(r['model'])
        lines.append(f"  {where(r['gpu'])} | {r['speed']:.0f} tokens a second")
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
    return [have[w.lower()] for w in wanted if w.lower() in have]


def find_studio(wanted):
    """Exact name first, then a downloaded model whose name contains it, such as another publisher's copy."""
    keys=[m['key'] for m in studio_models()]
    found=[]
    for w in wanted:
        short=w.split('/')[-1].lower()
        match=next((k for k in keys if k.lower()==w.lower()),None) or next((k for k in keys if short in k.lower()),None)
        if match and match not in found:
            found.append(match)
    return found


def missing(wanted,found):
    return [w for w in wanted if not any(w.split('/')[-1].lower() in f.lower() for f in found)]


def main(argv=None):
    global studio_on
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--ollama',nargs='*',default=OLLAMA,help='Exact tags from ollama list')
    p.add_argument('--studio',nargs='*',default=STUDIO,help='Model names in LM Studio')
    p.add_argument('--anytime',action='store_true',help='Run even close to the 9:00 AM daily run')
    args=p.parse_args(argv)
    now=datetime.now()
    if not args.anytime and 8*60<=now.hour*60+now.minute<9*60+30:
        sys.exit('The daily run needs the graphics card at 9:00 AM. Try again after 9:30.')
    try:
        if not find([JUDGE]):
            sys.exit('Install the current model first: ollama pull '+JUDGE)
        ollama=find(args.ollama)
    except OSError:
        sys.exit('Ollama is not running. Open it from the Start menu, because the current model judges every draft.')
    studio=[]
    if args.studio:
        try:
            studio=find_studio([*args.studio,OPTIONAL])
        except OSError:
            sys.exit('LM Studio is not answering. Open it and start its server, or run: lms server start')
        studio_on=True
    absent=[*missing(args.ollama,ollama),*missing(args.studio,studio)]
    if absent:
        print('Not downloaded, so skipped: '+', '.join(absent))
    models=[(m,Writer) for m in ollama]+[(m,StudioWriter) for m in studio]
    if len(models)<2:
        sys.exit('Only one model is ready. Download another in LM Studio, then run this again.')
    print('Comparing: '+', '.join(m for m,_ in models)+'\nClose games and heavy apps. This often takes 20 to 60 minutes.')
    results=[]
    for model,kind in models:
        try:
            results.append(measure(model,kind))
        except (OSError,RuntimeError,LookupError) as exc:
            why=type(exc).__name__+(f' {exc.code}' if isinstance(exc,HTTPError) else '')
            results.append(dict(model=model,gpu=None if kind is StudioWriter else 0,speed=0,problem='stopped: '+why))
            print('\n  stopped:',why)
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
