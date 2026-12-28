"""Interactive, local-only review. No file output, training, telemetry or cloud model."""
import argparse
import os
import re
import json
import sys
import trial22 as t


def connect():
    if sys.platform!='win32' or not t.device.FILE.is_file():
        raise PermissionError('Use the authorised Windows account')
    key=t.public_key()
    token=t.device.protect(t.device.FILE.read_bytes(),True).decode('ascii')
    def call(action,**payload):
        return t.pilot.request(t.pilot.PROJECT+'/rest/v1/rpc/member_network_work',
            dict(p_token=token,p_action=action,p_payload=payload),{'apikey':key})
    return call


def process(call,decide):
    job=call('claim')
    if 'ticket' not in job:
        return job.get('state','unknown')
    ticket=job['ticket']
    try:
        draft,_,_=t.make(job,None)
        approved=bool(draft) and decide(job['event'],job['context'],draft)
    except (Exception,KeyboardInterrupt):
        call('fail',ticket=ticket)
        raise
    reply=(call('submit',ticket=ticket,result=draft,reviewed=True) if approved
           else call('fail',ticket=ticket))
    if reply.get('state')!='recorded':
        return reply.get('state','unknown')
    return 'delivered' if approved else 'withheld'


def review(event,context,draft):
    print(json.dumps([event,context,draft],indent=2,ensure_ascii=True))
    print('Check the facts, ticket conditions, skill, addressee and follow-up. Never copy or train on these inputs.')
    return input('Type APPROVE to return this draft to the requesting member: ').strip()=='APPROVE'


def check_member_model():
    tag = t.nightly.MODEL
    digest = t.pilot.installed(tag).removeprefix('sha256:')
    if not t.pilot.installed(t.nightly.CHECKER).removeprefix('sha256:').startswith('7cdf5a0187d5'):
        raise ValueError('The approved checker is required for member review')
    # The approved Qwen 2.5 writer needs no pin. Every other writer does.
    if tag == t.nightly.CHECKER and digest.startswith('7cdf5a0187d5'):
        return
    # Switching a synthetic experiment must never silently switch member processing.
    pin = os.environ.get('HYDRA_NETWORK_MEMBER_DIGEST', '')
    if not re.fullmatch('[0-9a-f]{64}', pin) or digest != pin:
        raise ValueError('Pin the tested local model digest for member review')
    info = t.pilot.request(t.pilot.LOCAL+'/api/show', {'model': tag})
    if info.get('remote_host') or info.get('remote_model') or not info.get('model_info'):
        raise ValueError('Local weights required for member review')


def main():
    p=argparse.ArgumentParser()
    p.add_argument('action',choices=['status','review'])
    args=p.parse_args()
    if not sys.stdin.isatty() or not sys.stdout.isatty():
        raise PermissionError('Private interactive terminal required')
    call=connect()
    if call('status').get('state')!='paired':
        raise PermissionError('Worker unavailable')
    if args.action=='status':
        print('Paired for opt-in requests')
        return 0
    check_member_model()
    for _ in range(16):
        state=process(call,review)
        print(state)
        if state!='delivered':
            return 0 if state in ('idle','busy','cancelled') else 1
        if input('Review another? [y/N] ').strip().lower()!='y':
            break
    return 0


if __name__=='__main__':
    try:
        sys.exit(main())
    except (Exception,KeyboardInterrupt) as exc:
        sys.exit('Stopped: '+type(exc).__name__+'. Check pairing, local model and connection privately.')
