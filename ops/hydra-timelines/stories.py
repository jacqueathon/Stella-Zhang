"""Private employer stories. Preserve the distinction between facts and interpretations."""
from datetime import date, datetime, timezone
from hashlib import sha256
import re
from urllib.parse import urlsplit, parse_qsl

from angles import ANGLES
from numbers23 import compare, _money, _usable

D = date.fromisoformat
PILOT = ('True Anomaly','Rocket Lab','Anduril Industries','SpaceX','Reddit','Figma',
         'DoorDash','Scale AI','Hadrian','Action Property Management')
PROHIBITED = re.compile(r'\b(?:you should|should apply|avoid joining|recommended employer|'
                        r'apply now|risk score|guaranteed|safe bet|likely bonus|job security is)\b',re.I)


def fingerprint(e):
    return sha256(''.join(e[k] for k in ('date','url','text')).encode()).hexdigest()


def safe(url):
    p=urlsplit(url)
    if (p.scheme!='https' or not p.hostname or p.hostname!=p.netloc.lower()
        or not re.fullmatch(r'(?:[a-z0-9-]+\.)+[a-z]{2,}',p.hostname)
        or re.search(r'[\s<>\\\x00-\x1f]',url)):
        raise ValueError('Unusable source')
    return p


def distinct_events(events, cutoff):
    seen=set()
    for e in sorted(events,key=lambda e:e['date'],reverse=True):
        if e['source']!='fact' or not 0<=(cutoff-D(e['date'])).days<=730:
            continue
        u=safe(e['url'])
        args=sorted((k,v) for k,v in parse_qsl(u.query)
                    if not k.lower().startswith(('utm_','hslang','fbclid','gclid')))
        key=(e['date'],u.hostname,u.path.rstrip('/'),tuple(args))
        if key not in seen:
            seen.add(key)
            yield e


def event_sentence(e,name):
    words=e['text'].strip()
    first=words.split()[0]
    if first in ('Reported','Announced','Described','Published','Expanded','Promoted','Lists','Describes'):
        words=name+' '+words[0].lower()+words[1:]
    return words


def timeline(report,events,day,name):
    rows=[dict(date=e['date'],type='event',text=event_sentence(e,name),direction=e['direction'],
               links=[dict(url=e['url'],label=safe(e['url']).hostname.removeprefix('www.'))]) for e in events]
    if report['scope']=='issuer':
        for q in report['quarters']:
            end=D(q['end'])
            if end>day or not 79<=(end-D(q['start'])).days<=99:
                raise ValueError('Invalid quarterly period')
            links={}
            fields=[]
            for k,label in [('revenue','Revenue'),('operating_income','Operating income'),
                            ('net_income','Net income'),('rd','R&D')]:
                m=q['metrics'].get(k)
                if not m:
                    continue
                if not _usable(m,report['sources'],end,day):
                    raise ValueError('Missing financial source')
                fields.append(label+' '+_money(m['value'])+(' (calculated)' if m['method']=='derived' else ''))
                for ref in m['sources']:
                    source=report['sources'][ref['ref']]
                    host=safe(source['url']).hostname.removeprefix('www.')
                    links[source['url']]=dict(url=source['url'],label=host+' · '+source['filed'])
            if fields:
                start=D(q['start'])
                text=f'From {start.day} {start:%b %Y}. '+' · '.join(fields)
                rows.append(dict(date=q['end'],type='quarter',text=text,direction=None,links=list(links.values())))
    return sorted(rows,key=lambda x:x['date'],reverse=True)


def short_money(value):
    scale, label=(1e9,'bn') if abs(value)>=1e9 else (1e6,'m')
    places=3 if label=='bn' else 1
    amount=f'{value/scale:,.{places}f}'.rstrip('0').rstrip('.')
    return 'US$'+amount+label


def recruitment(n, counts, team=None):
    if n==0:
        return 'HydraStack captured no active adverts in this snapshot.'
    intro=f'HydraStack recorded {n:,} active '+('advert' if n==1 else 'adverts')
    if n==1:
        return intro+'. A single listing cannot establish a wider recruitment pattern.'
    ranked=sorted((k for k in counts if k!='unknown'),key=lambda k:(-counts[k],k))
    target=team if team and counts.get(team,0)>=2 else next(iter(ranked),None)
    if counts.get('unknown',0)>n/2 and not team:
        return intro+f'. The titles of {counts["unknown"]:,} did not identify a department.'
    if target and counts[target]>=2:
        if counts[target]==n:
            return intro+f'. All {n:,} titles were classified under {target}.'
        return intro+f', including {counts[target]:,} classified under {target} by job title.'
    return intro+'.'


def question_for(team):
    return {'engineering':'Which technical milestone would I work on first, and how would the team assess progress?',
        'sales':'Would this role focus on winning new business or developing existing accounts?',
        'operations':'Which process would I be responsible for, and how does the team measure it?',
        'finance':'Which business decisions would my analysis inform, and who would use it?',
        'product':'Which customer problem would I be expected to investigate first?',
        'marketing':'Which audience and campaign outcomes would I be responsible for?'}.get(team,
        'What prompted this opening, and what would the person joining be expected to deliver first?')


def story(row, as_of):
    name=row['employer']
    day=D(as_of)
    report=row['report']
    counts={k:v['active'] for k,v in row['departments'].items()}
    n=row['openings']
    if report['name']!=name or sum(counts.values())!=n or any(v<0 for v in counts.values()):
        raise ValueError('Identity or department mismatch')
    events=list(distinct_events(row['events'],day))
    financial=compare(report,day)
    notes=financial['notes']
    if row['flagged']:
        notes.append('An unverified or disputed item needs editorial review. It is excluded from the briefing.')
    if report['scope']=='separate_entity':
        notes.append('Figures for related companies have been excluded.')
    if report['scope']=='ir_only':
        notes.append('Trading updates are separate from standalone quarterly amounts.')
    if report.get('ir_status')=='not_run' and report.get('quarters'):
        notes.append('Financial figures come from the stored backfill. Live investor page updates are pending.')
    pilot=row['pilot_draft']
    team=None
    hypothesis=alternative=implication=None
    recent=[e for e in events if (day-D(e['date'])).days<=180]
    adverse=next((e for e in recent if e['direction'] in ('adverse','mixed')),None)
    anchor=None
    question=None
    if pilot and name in PILOT and pilot.get('state')=='private_draft':
        anchor=next((e for e in recent if fingerprint(e)[:20]==pilot.get('anchor')),None)
        if anchor or not pilot.get('anchor'):
            question=pilot['question']
        if anchor and not adverse and not row['flagged']:
            hypothesis,alternative,implication=(pilot[k] for k in ['hypothesis','alternative','implication'])
            team={'DoorDash':'operations','Figma':'sales','Reddit':'sales'}.get(name,'engineering')
    elif name in ANGLES and not adverse and not row['flagged']:
        token,dept,*copy=ANGLES[name]
        anchor=next((e for e in recent if fingerprint(e)[:16]==token),None)
        if anchor and counts.get(dept,0)>=2:
            team=dept
            hypothesis,alternative,implication,question=copy
    if not team or counts.get(team,0)<2:
        hypothesis=alternative=implication=None
        team=None
    if not question:
        question=('How has this team’s remit changed, and is this post new or a replacement?' if adverse else
                  question_for(max((k for k in counts if k!='unknown'),key=counts.get,default=None)))
    main=adverse or anchor or next(iter(recent),None)
    parts=[]
    comp=next((c for c in financial['comparisons'] if c['metric']=='revenue'),None)
    if comp:
        end=D(comp['current_end'])
        delta=comp['change_pct']
        change=(f', {"up" if delta>0 else "down"} {abs(delta):.1f}% year on year' if delta else
                f', compared with {short_money(comp["prior"])} a year earlier')
        parts.append(f'For the quarter ended {end.day} {end:%B %Y}, {name} recorded revenue of '
                     f'{short_money(comp["current"])}{change}.')
    if main and not (comp and main['direction']!='mixed' and
                     re.match(r'Reported more than .*net revenue growth',main['text'])):
        event_day=D(main['date'])
        sentence=event_sentence(main,name)
        if re.match(r'^(In |By |The |Management )',sentence):
            parts.append(sentence)
        else:
            parts.append(f'In {event_day:%B %Y}, '+sentence)
    if not main and not comp:
        notes.append('No recent corporate development or comparable quarter cleared the checks for this briefing.')
    parts.append(recruitment(n,counts,team))
    if hypothesis and alternative and len((' '.join(parts)+' '+hypothesis+' '+alternative).split())<=120:
        parts.extend([hypothesis,alternative])
    elif adverse:
        parts.append('The records do not establish how individual vacancies relate to this development.')
    elif n>1:
        parts.append('Adverts alone cannot distinguish new positions from replacements.')
    summary=' '.join(parts)
    if (bool(hypothesis)!=bool(alternative) or len(summary.split())>120 or
        any(PROHIBITED.search(x) for x in [summary,question,hypothesis,alternative,implication] if x)):
        raise ValueError('Editorial review required')
    return dict(employer=name,as_of=as_of,openings=n,departments=counts,pilot=name in PILOT,
                summary=summary,financial=financial,timeline=timeline(report,events,day,name),
                hypothesis=hypothesis,alternative=alternative,implication=implication,
                question=question,review_count=row['review_count'],state='private_draft',
                hiring_at=row['hiring_at'],assembled=row['assembled'],financial_at=row['financial_at'])


def build(rows,day):
    batch={r['id']:story(r,day) for r in rows}
    if not batch or len(batch)!=len(rows):
        raise ValueError('Empty or repeated employer key')
    return batch


def ordered(batch):
    return sorted(batch.values(),key=lambda r:(PILOT.index(r['employer']) if r['pilot'] else len(PILOT),
                                              not bool(r['financial']['text']),not bool(r['timeline']),r['employer'].casefold()))
