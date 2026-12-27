"""Restricted, development-only evaluation. No production endpoint or publication."""
import argparse
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import sys
import time

HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE.parent/'network-plan'),str(HERE.parent/'network-operator')]
import device
import nightly
import pilot
import trial22

nightly.MODEL=nightly.NEW_WRITER  # Development only. The checker stays on the model that passed its exam.

URL='https://tntnzmocmlvrbyhvltiz.supabase.co/rest/v1/rpc/lab_eval'
LOCAL='http://127.0.0.1:11434/api/generate'
HOME=Path(os.environ.get('LOCALAPPDATA','.'))/'HydraStack'/'NetworkLab'
MARKS={'grounded','specific_benefit','audience_fit','no_invented_details'}
PROMPTS={
 'control':'',
 'topic':'Choose a verbatim session topic first. Use it in both the question and note. State one concrete decision it informs. ',
 'audience':'Describe a specific takeaway and how to apply it. For groups address attendees collectively. For a target connect their session to the stated skill and focus. ',
 'concise':'Use simple sentences under 100 characters. Tie the question and benefit to a named programme topic. '
}


def credential(create=False):
    if os.name!='nt' or not os.getenv('LOCALAPPDATA'):
        raise RuntimeError('Windows account required')
    HOME.mkdir(exist_ok=True,parents=True)
    f=HOME/'dev-only.bin'
    if create and not f.exists():
        encrypted=device.protect(secrets.token_hex(32).encode())
        with f.open('xb') as stream:
            stream.write(encrypted)
    return device.protect(f.read_bytes(),True).decode('ascii')


def rpc(op,**payload):
    key=(HOME/'dev-publishable.txt').read_text(encoding='utf-8-sig').strip()
    if not re.fullmatch('sb_publishable_[a-zA-Z0-9_-]+',key):
        raise ValueError('Use a development publishable key')
    result=pilot.request(URL,dict(secret=credential(),op=op,p=payload),{'apikey':key})
    if result.get('state')=='locked':
        raise PermissionError('Development uploader is locked')
    return result


def evaluate(task,variant):
    # Reuse the exact merged generator in this single-purpose, single-threaded process.
    # Capture the independent verdict locally, including valid negative verdicts.
    original=pilot.request
    start=time.monotonic()
    feedback=''
    for attempt in range(3):
        replies=[]
        def capture(url,payload,**kwargs):
            if url!=LOCAL:
                raise PermissionError('Local inference only')
            reply=original(url,payload,**kwargs)
            replies.append(json.loads(reply['response']))
            return reply
        data=dict(case=task['case_id'],attempts=attempt+1)
        try:
            pilot.request=capture
            draft=nightly.generate(task['event'],task['context'],attempt,trial22.BASE+PROMPTS[variant]+feedback,review=False)
            # The same rules and checker that guard the live tools.
            problem=trial22.screen(task['event'],task['context'],draft)
            if not problem:
                # The database needs four marks. Here they mean: accepted by the rules and checker.
                data.update(outcome='passed',draft=draft,marks=dict.fromkeys(MARKS,True))
                break
            data.update(outcome='withheld',draft=draft,reason=f'Checker {problem[0]}. {problem[1]}'.strip()[:240])
            feedback='Rewrite. '+trial22.RULES[problem[0]]+' '+problem[1]+' '
        except (ValueError,KeyError,IndexError,TypeError) as exc:
            reason=str(exc) if type(exc) is ValueError else 'Malformed output'
            verdict=replies[1] if len(replies)==2 else None
            if (isinstance(verdict,dict) and set(verdict)==MARKS
                    and all(type(v) is bool for v in verdict.values()) and not all(verdict.values())):
                data.update(outcome='rejected',draft=replies[0],marks=verdict,
                            reason='Failed: '+', '.join(sorted(k for k in MARKS if not verdict[k])))
            else:
                data.update(outcome='withheld',reason=reason[:240])
                # Never upload raw malformed text or output rejected by the field validator.
                if replies and reason.startswith(('Use exact','Address the whole','Explain a specific','Review failed')):
                    data['draft']=replies[0]
            feedback='Rewrite. '+data['reason']+' '
        except (OSError,RuntimeError) as exc:
            data.update(outcome='error',reason=type(exc).__name__)
            break
        finally:
            pilot.request=original
    data['ms']=int(1000*(time.monotonic()-start))
    return data


def candidate(summary,day):
    """Rotate through the variants, so each gets a fair number of days."""
    return ('topic','audience','concise')[day%3]


def decision(baseline,trial):
    if any(baseline[k]!=trial[k] for k in ('dataset','model','assigned')):
        return 'Incomparable runs. Keep control.'
    if any(s['missing'] or s['errors'] or s['assigned']!=16 for s in (baseline,trial)):
        return 'Incomplete or failed run. Keep control.'
    # One or two drafts either way is ordinary variation between runs.
    if trial['passed']>=baseline['passed']+3 and trial['false_approvals']==0:
        return 'Candidate improved the model score. Request human review.'
    return 'Keep control.'


def batch(model,day,variant,deadline,call=rpc):
    version=variant+'_'+hashlib.sha256((HERE/'evaluate.py').read_bytes()+
        b''.join(Path(m.__file__).read_bytes() for m in (nightly,nightly.quality,trial22,trial22.checker))).hexdigest()[:10]
    run=day+'_'+model[-12:]+'_'+version
    for task in call('start',run=run,model=model,version=version)['pending']:
        if time.monotonic()>=deadline:
            break
        result=evaluate(task,variant)
        call('record',run=run,**result)
        if result['outcome']=='error':
            break
    return call('summary',run=run)


def main(action):
    if action=='fingerprint':
        print('Development fingerprint only:',hashlib.sha256(credential(True).encode()).hexdigest())
        return
    pilot.installed(nightly.CHECKER)
    digest=pilot.installed(nightly.MODEL).removeprefix('sha256:')
    if not re.fullmatch('[0-9a-f]{12,64}',digest):
        raise ValueError('Missing model digest')
    if rpc('status')['state']!='ready':
        raise PermissionError()
    if action=='status':
        print('Development uploader ready')
        return
    today=datetime.now(timezone.utc).date()
    day=today.strftime('%Y%m%d')
    model=nightly.MODEL+'@'+digest
    deadline=time.monotonic()+7200
    baseline=batch(model,day,'control',deadline)
    report=dict(control=baseline,decision='Incomplete or failed control. Keep control.')
    if not baseline['missing'] and not baseline['errors'] and time.monotonic()<deadline:
        variant=candidate(baseline,today.toordinal())
        trial=batch(model,day,variant,deadline)
        report.update(candidate=trial,decision=decision(baseline,trial))
    summary=json.dumps(report,indent=2)
    (HOME/(day+'.json')).write_text(summary,encoding='utf-8')
    print(summary)
    if any(s.get('errors') or s.get('missing') for s in report.values() if isinstance(s,dict)):
        raise SystemExit(2)


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('action',choices=('fingerprint','status','evaluate'))
    try:
        main(parser.parse_args().action)
    except Exception as exc:
        sys.exit('Stopped: '+type(exc).__name__+'. Check local model, dev key and approval. No automatic release.')
