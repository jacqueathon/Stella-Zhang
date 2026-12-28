"""Opt-in development lab only. One bounded tick per Windows task invocation."""
import argparse
from contextlib import redirect_stderr, redirect_stdout
from datetime import datetime, timedelta
import hashlib
import json
import os
from pathlib import Path
import re
import sys
import time
from urllib.request import build_opener, ProxyHandler

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent/'network-lab'))
import evaluate as lab

HOME = lab.HOME/'WorkerV2'
URL = 'https://tntnzmocmlvrbyhvltiz.supabase.co/rest/v1/rpc/lab_worker_v2'
SOURCE = 'https://raw.githubusercontent.com/jacqueathon/Stella-Zhang/{}/collectors/network-worker/prompt.json'
BUNDLED = 'bundled'


def save(name, value):
    tmp = HOME/(name+'.tmp')
    tmp.write_text(json.dumps(value), encoding='utf8')
    tmp.replace(HOME/name)


def read(name):
    path = HOME/name
    return json.loads(path.read_text(encoding='utf8')) if path.exists() else {}


def beat(stage, release):
    key = (lab.HOME/'dev-publishable.txt').read_text(encoding='utf-8-sig').strip()
    if not re.fullmatch('sb_publishable_[a-zA-Z0-9_-]+', key):
        raise ValueError('Development key required')
    result = lab.pilot.request(URL, dict(secret=lab.credential(), stage=stage, release=release),
                               {'apikey':key}, timeout=12)
    if result.get('state') != 'ready':
        raise PermissionError('Worker locked or paused')
    return result


def download(revision):
    if not re.fullmatch('[0-9a-f]{40}', revision):
        raise ValueError('Expected full commit ID')
    opener = build_opener(lab.pilot.NoRedirect(), ProxyHandler({}))
    with opener.open(SOURCE.format(revision), timeout=15) as response:
        return response.read(2049)


def decode(raw, digest):
    if len(raw)>2048 or hashlib.sha256(raw).hexdigest()!=digest:
        raise ValueError('Unverified prompt file')
    obj = json.loads(raw.decode('utf8'))
    if not isinstance(obj,dict) or set(obj)!={'instruction'} or not isinstance(obj['instruction'],str):
        raise ValueError('Invalid prompt')
    text = obj['instruction'].strip()
    if not 10<=len(text)<=600 or not text.isprintable():
        raise ValueError('Invalid instruction')
    return text+' '


def smoke(prefix, show=False):
    # Both samples run even on validation failure. No database call.
    passed = True
    for label, ctx in [('shared',None),('personalised',lab.nightly.CONTEXT)]:
        feedback = ""
        for attempt in range(3):
            try:
                draft = lab.nightly.generate(lab.nightly.SAMPLE,ctx,attempt,prefix+feedback)
                print(label,'passed',attempt+1)
                if show:
                    print(json.dumps(draft,ensure_ascii=True))
                break
            except (ValueError,KeyError,IndexError,TypeError) as exc:
                feedback = 'Rewrite. '+(str(exc) if type(exc) is ValueError else 'Use the exact JSON schema.')+' '
        else:
            print(label,'failed')
            passed = False
    return passed


def select_prompt(policy):
    digest = policy.get('digest') or BUNDLED
    if digest == BUNDLED:
        if not smoke(''):
            raise ValueError('Smoke failed')
        save('active.json',{})
        return BUNDLED,'',False
    try:
        cached = read('active.json')
        raw = (cached['raw'].encode() if cached.get('digest')==digest else download(policy['revision']))
        prefix = decode(raw,digest)
        if smoke(prefix):
            save('active.json',dict(digest=digest,raw=raw.decode()))
            return digest,prefix,False
    except (ValueError,KeyError,OSError,TypeError):
        pass
    # Never re-use a withdrawn remote revision. The bundled control must also pass.
    beat('rollback',BUNDLED)
    if not smoke(''):
        raise ValueError('Fallback failed')
    save('active.json',{})
    return BUNDLED,'',True


def run_batch(model,day,variant,prefix,release,deadline):
    tag = 'v2_'+variant+'_'+hashlib.sha256(prefix.encode()).hexdigest()[:16]
    lab.PROMPTS[tag] = prefix+lab.PROMPTS[variant]
    def guarded(op,**payload):
        beat('running',release)
        return lab.rpc(op,**payload)
    result = lab.batch(model,day,tag,deadline,call=guarded)
    if result['assigned']!=16 or result['missing'] or result['errors']:
        raise RuntimeError('Incomplete run')
    return result


def tick(now):
    # Use a local 02:00 boundary even when the machine wakes after midnight.
    day = (now-timedelta(hours=2)).date()
    stamp = day.strftime('%Y%m%d')
    state = read('state.json')
    if state.get('day')!=stamp:
        state = dict(day=stamp,tries=0)
    if state.get('done') or state['tries']>=3:
        beat(state.get('outcome','failed'),state.get('release',BUNDLED))
        return 0 if state.get('done') else 1
    lab.nightly.SEED = 71  # The smoke check always uses the same seeds, also on a retry.
    policy = beat('checking',BUNDLED)
    deadline = time.monotonic()+7200
    before = state['tries']
    stage = 'model_error'
    try:
        lab.pilot.installed(lab.nightly.CHECKER)
        digest = lab.pilot.installed(lab.nightly.MODEL).removeprefix('sha256:')
        if not re.fullmatch('[a-f0-9]{12,64}',digest):
            raise ValueError('Invalid model digest')
        model = lab.nightly.MODEL+'@'+digest
        stage = 'smoke_failed'
        release,prefix,fallback = select_prompt(policy)
        stage = 'incomplete'
        config = [model,release,policy['challenger']]
        if state.get('config',config)!=config:
            raise RuntimeError('Configuration changed during recovery')
        state.update(config=config,release=release,tries=state['tries']+1)
        save('state.json',state)
        # After the fixed smoke check. Both batches share the day's seeds, so the comparison stays paired.
        lab.nightly.SEED = 1000+3*day.toordinal()
        control = run_batch(model,stamp,'control',prefix,release,deadline)
        variant = policy['challenger']
        if variant=='adaptive':
            variant = lab.candidate(control,day.toordinal())
        if variant not in ('topic','audience','concise') or time.monotonic()>=deadline:
            raise RuntimeError('No challenger')
        trial = run_batch(model,stamp,variant,prefix,release,deadline)
        report = dict(control=control,challenger=trial,decision=lab.decision(control,trial))
        save(stamp+'.json',report)
        outcome = 'rollback' if fallback else 'complete'
        state.update(done=True,outcome=outcome)
        save('state.json',state)
        beat(outcome,release)
        return 2 if fallback else 0
    except PermissionError:
        raise
    except Exception:
        if state['tries']==before:
            state['tries'] += 1
        if not state.get('done'):
            state['outcome'] = stage
            save('state.json',state)
        beat(stage,state.get('release',BUNDLED))
        raise


def samples():
    fixture = (HERE.parent/'network-lab'/'fixture.sql').read_text(encoding='utf8')
    rows = json.loads(fixture.split('$events$')[1])
    cases = [dict(case_id=row['event']['id']+'_'+kind,event=row['event'],context=ctx)
             for row in rows for kind,ctx in [('shared',None),('personal',row['ctx'])]]
    if len(cases)!=16 or len({c['case_id'] for c in cases})!=16:
        raise ValueError('Expected 16 distinct cases')
    return cases


def offline():
    if not smoke('',show=True):
        return 1
    passed = 0
    for case in samples():
        result = lab.evaluate(case,'control')
        print(case['case_id'],result['outcome'],result['attempts'],result.get('reason',''))
        passed += result['outcome']=='passed'
    print('Local model passes',passed,'of 16')
    return 0 if passed==16 else 1


def quiet(run=None, sleep=time.sleep, now=datetime.now):
    """Scheduled entry point without a window. Retries a failed day, for example while Ollama is starting."""
    run = run or tick
    with (HOME/'latest.log').open('w',encoding='utf8',buffering=1) as log, redirect_stdout(log), redirect_stderr(log):
        for attempt in range(3):
            print(now().isoformat(timespec='seconds'),'attempt',attempt+1)
            try:
                code = run(now())
                print('finished',code)
                return code
            except PermissionError:
                print('Locked or paused. No retry.')
                return 1
            except Exception as exc:
                print('failed',type(exc).__name__)
            if attempt<2:
                sleep(600)
    return 1


def main(action):
    if action in ('check','offline'):
        lab.pilot.installed(lab.nightly.CHECKER)
        lab.pilot.installed(lab.nightly.MODEL)
        if action=='offline':
            return offline()
        return 0 if smoke('') else 1
    if sys.platform!='win32' or not os.getenv('LOCALAPPDATA'):
        raise PermissionError('Windows only')
    import msvcrt
    HOME.mkdir(parents=True,exist_ok=True)
    with (HOME/'worker.lock').open('a+b') as lock:
        msvcrt.locking(lock.fileno(),msvcrt.LK_NBLCK,1)
        if action=='status':
            beat('idle',BUNDLED)
            return 0
        return quiet() if action=='scheduled' else tick(datetime.now())


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('action',choices=['check','offline','status','tick','scheduled'])
    try:
        sys.exit(main(parser.parse_args().action))
    except PermissionError:
        sys.exit('Locked, paused or unavailable. No further work.')
    except Exception as exc:
        sys.exit('Worker stopped: '+type(exc).__name__)
