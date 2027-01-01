"""Claim one local evidence task or finish with a validated private attribution."""
import argparse,json,sys,uuid
from pathlib import Path
import worker
from urllib.parse import urlsplit
from sources import canonical
def run(home,action,file=None):
    if not home.is_dir():raise ValueError('private home')
    state=home/'current-research.json'
    with worker.connect() as db:
        if db.info.host!='127.0.0.1' or db.info.dbname not in ('lab','preview'):raise ValueError('local evidence staging only')
        if action=='resume':
            (home/'checkpoints').mkdir(exist_ok=True)
            return worker.run_packets(home)
        if action=='claim':
            if state.exists():
                t=json.loads(state.read_text())
                if worker.beat(db,t):return
            task=worker.claim(db,'operator-'+str(uuid.uuid4()),['profile research','cross-check','duplicate','replacement'])
            if task:
                person=db.execute("select card from net42.people where id=%s",(task['person'],)).fetchone()
                item={k:task[k] for k in ['id','worker','tries','person','company','kind']}
                item['card']=person['card']
                state.write_text(json.dumps(item,ensure_ascii=True))
            elif state.exists():state.unlink()
            return
        t=json.loads(state.read_text())
        if action=='renew':
            if not worker.beat(db,t):raise RuntimeError('claim again')
            return
        if action=='defer':
            if not db.execute("""update net42.work set state='ready',tries=0,due=now()+interval '7 days',
              lease=null,checkpoint=%s where id=%s and worker=%s and lease>now() and state='busy'""",
              (worker.J({'result':'insufficient evidence'}),t['id'],t['worker'])).rowcount:raise RuntimeError('lease expired')
            state.unlink()
            return
        d=json.loads(file.read_text(encoding='utf-8-sig'))
        src=d['url'];url=canonical(d['linkedin'])
        a=urlsplit(src)
        if (not url or a.scheme!='https' or not a.hostname or a.username or a.password or
            any(x in a.hostname for x in ('linkedin.com','lnkd.in')) or d.get('explicit_attribution') is not True):
            raise ValueError('an explicit external source and direct URL are required')
        with db.transaction():
            if not worker.beat(db,t):raise RuntimeError('lease expired')
            if t['kind']!='profile research':raise ValueError('manual evidence adjudication needed')
            db.execute("select pg_advisory_xact_lock(hashtextextended(lower(%s::text),42))",(url,))
            p=db.execute("""select * from net42.people where id=%s and version=1 and publication='hold'
              and card->>'LinkedIn'='' and not exists(select from net42.queue where person=%s) for update""",(t['person'],t['person'])).fetchone()
            if not p or d['name']!=p['card']['Name'] or d['employer']!=p['card']['Employer']:raise ValueError('identity changed')
            if db.execute("select from net42.people where lower(rtrim(card->>'LinkedIn','/'))=lower(rtrim(%s,'/'))",(url,)).fetchone():
                raise ValueError('possible duplicate, do not merge')
            card=p['card']
            card.update(ProfileSource=src,LinkedIn=url,ProfileStatus='Attributed, manual check needed',Question='Personally match the profile, current employer and title.')
            card['Assessments']['accessibility']='Attributed profile'
            db.execute("insert into net42.history(person,version,card) select id,version,card from net42.people where id=%s",(p['id'],))
            db.execute("""update net42.people set version=version+1,card=%s,updated=now(),
              status=case when status='partial' then 'pending' else status end where id=%s""",(worker.J(card),p['id']))
            db.execute("""insert into net42.evidence(person,url,publisher,observed,claims) values(%s,%s,%s,current_date,%s)
             on conflict(person,url) do update set claims=net42.evidence.claims||excluded.claims,rights=false""",
             (p['id'],src,a.hostname,worker.J(dict(Name=d['name'],LinkedIn=url))))
            db.execute("insert into net42.queue(person,priority) values(%s,%s)",(p['id'],800+(card.get('Score') or 0)))
            worker.finish(db,t,dict(result='attributed',source=src))
        state.unlink()
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('home',type=Path)
    parser.add_argument('action',choices=['claim','renew','attribute','defer','resume'])
    parser.add_argument('file',nargs='?',type=Path)
    run(**vars(parser.parse_args()))
