"""Private editorial pilot. Every tailored explanation expires with its source."""
from datetime import date, datetime, timezone
from hashlib import sha256
import re

from evidence import review

# Exact date + URL + wording pins the evidence behind each editorial hypothesis.
# If this record changes, is disputed or ages out, fall back to descriptive copy.
PILOT = {
    'True Anomaly': (
        'c4306f266ab1bbe0b11f', 'engineering',
        'True Anomaly announced an expansion of its mission operations facilities in Colorado Springs.',
        'Some engineering roles could involve preparing systems for the expanded facilities.',
        'The adverts could also cover existing programmes or replacement posts at other sites.',
        'Someone assigned to the facility could work on the handover from system testing to day-to-day operations.',
        'Which site would this role support, and what would change once the facility is operational?'),
    'Rocket Lab': (
        'a44572142a085c12c702', 'engineering',
        'Rocket Lab reported its 26th and final launch of 2026, an Electron mission carrying an Earth observation satellite from New Zealand.',
        'Preparing for further missions could create work in integration and testing.',
        'Engineering vacancies could also sit in satellite services or product development, outside launch operations.',
        'A role tied to launches might involve coordinating test deadlines with flight teams. A product role could follow a different timetable.',
        'How much of the work follows a launch schedule, and how much follows a product roadmap?'),
    'Anduril Industries': (
        'c4ef0a1831e2aafcd3a2', 'engineering',
        'Anduril and Qualcomm announced BlueChip, a US computer manufacturing initiative.',
        'Translating a hardware design into repeatable production could require engineers to define tests and quality checks.',
        'The listings cover the wider business and could relate to separate products or established programmes.',
        'A manufacturing assignment could involve working with suppliers to resolve issues that surface during production.',
        'Which product would I work on, and is it in prototyping, initial production or ongoing delivery?'),
    'SpaceX': (
        'b2ca507ecc2cd8439039', 'engineering',
        'SpaceX disclosed that it ended its review of a potential combination with Tesla after the parties failed to agree terms.',
        None,
        None,
        'The filing does not say whether a team’s funding, responsibilities or reporting lines changed. Those details depend on the programme.',
        'Which programme funds this position, and what commitments are already in place for the next year?'),
    'Reddit': (
        '4da39b1eb8b7cb4349e4', 'sales',
        'Reddit announced tools for advertisers to disclose AI use in applicable markets and outlined planned changes to its advertising API.',
        'Some client-facing work could involve explaining the disclosure tools to advertisers.',
        'Sales roles could instead involve developing new accounts or managing existing relationships.',
        'Someone supporting the rollout might translate changes in advertising tools into practical guidance for clients.',
        'How much time would I spend helping existing clients adopt product changes compared with winning new accounts?'),
    'Figma': (
        '807236a34f4fde111e71', 'sales',
        'Figma reported that by the end of September, 1,717 paying customers each generated over $100,000 in annual recurring revenue, up by more than 450 year on year.',
        'Larger accounts could require sales teams to coordinate renewals across several groups within a customer’s organisation.',
        'The roles could instead focus on winning new customers. The listings captured here cover only part of the labour market.',
        'An existing-account role could involve discussions with procurement teams, while a new-business role might centre on prospecting.',
        'What share of the team’s targets comes from renewals, account expansion and new customers?'),
    'DoorDash': (
        '5b66a2965eea94d4163f', 'operations',
        'DoorDash reported 993 million orders in the third quarter, up 28% year on year.',
        'Higher order volumes could increase the work involved in scheduling deliveries and resolving delays.',
        'The roles could also support new services or cover routine turnover. The order figure spans the business.',
        'Someone working on delivery operations might analyse where delays occur and test changes with local teams.',
        'Which measure would I work on first, and would I be responsible for a local market or a wider programme?'),
    'Scale AI': (
        '4f2ce51248bc5c481ae5', 'sales',
        'Scale AI announced a partnership with Google Cloud to develop and evaluate AI agents for Gemini business customers.',
        None, None,
        'A partnership-facing role could involve explaining how businesses evaluate AI agents. The available advert data does not establish that assignment.',
        'Would this role cover direct sales, partner accounts or both, and who would own implementation?'),
    'Hadrian': (None, 'engineering', None, None, None, None,
                'Which production or engineering milestone would this role support, and is it a new position or a replacement?'),
    'Action Property Management': (None, None, None, None, None, None,
                'Would I support a single property or several communities, and how is the workload divided?'),
}

BANNED = re.compile(r'\b(you should|apply now|avoid joining|safe bet|guaranteed?|best employer|'
                    r'likely bonuses|risk score|recommend joining|should join|should apply)\b', re.I)


def fingerprint(event):
    return sha256(''.join(event[k] for k in ('date','url','text')).encode()).hexdigest()[:20]


def brief(row, events, day):
    name, n = row['employer'], row['openings']
    anchor, team, context, hypothesis, alternative, implication, question = PILOT[name]
    count = row['departments'].get(team, {}).get('active', 0)
    unknown = row['departments'].get('unknown', {}).get('active', 0)
    match = next((x for x in events if fingerprint(x) == anchor and
                  0 <= (date.fromisoformat(day)-date.fromisoformat(x['date'])).days <= 180), None)
    tally = f'HydraStack recorded {n:,} active job {"advert" if n==1 else "adverts"}'
    if count:
        tally += f' and classified {count:,} under {team} based on the {"title" if n==1 else "titles"}'
    tally += '.'
    if not match or not count:
        hypothesis = alternative = implication = None
        summary = tally
        if unknown:
            summary += f' The titles of {unknown:,} adverts gave too little information to assign a department.'
        if not events:
            summary += ' No dated company announcement has cleared the checks for this briefing.'
        summary += ' The snapshot cannot distinguish expansion from replacement hiring or establish how many people will be hired.'
        if anchor:
            question = 'What prompted this opening, and which team would the person joining support?'
    else:
        when = date.fromisoformat(match['date'])
        summary = f'{when.day} {when:%B %Y}. {context} {tally} '
        if n < 3 or count < 2:
            hypothesis = alternative = None
        if hypothesis:
            summary += hypothesis + ' ' + alternative
        else:
            summary += ('The disclosure gives no evidence that the talks affected recruitment.'
                        if name == 'SpaceX' else 'The sample is too small to connect recruitment to this announcement.')
    draft = dict(state='private_draft', summary=summary, hypothesis=hypothesis,
                 alternative=alternative, implication=implication, question=question,
                 anchor=fingerprint(match) if match and count else None)
    if (len(summary.split()) > 120 or any(BANNED.search(v) for v in draft.values() if v)
            or bool(hypothesis) != bool(alternative)):
        raise ValueError('Editorial check failed')
    return draft


def assemble(rows):
    batch, previews = {}, {}
    for row in rows:
        key, name = row['id'], row['employer']
        if key in batch or sum(t['active'] for t in row['departments'].values()) != row['openings']:
            raise ValueError('Duplicate employer or invalid department totals')
        day = datetime.fromisoformat(row['snapshot']).astimezone(timezone.utc).date().isoformat()
        candidates = [dict(x, index=i) for i, x in enumerate(row['candidates'])]
        result = review(name, candidates, as_of=day)
        marks = [[x['index'],x.get('topic') if x.get('direction') else 'other',
                  x.get('direction','unclear'),x.get('reason')]
                 for x in result['events'] + result['review']]
        if len(marks)+result['duplicates']!=len(candidates):
            raise ValueError('Source accounting mismatch')
        packet = dict(revision=row['revision'],marks=marks,duplicates=result['duplicates'])
        if name in PILOT:
            packet['draft'] = brief(row, result['events'], day)
            previews[name] = dict(employer=name,as_of=day,openings=row['openings'],
                departments={k:v['active'] for k,v in row['departments'].items()},
                events=result['events'],
                workforce_review=next((r['url'] for r in result['review']
                    if r.get('reason')=='verify_news' and r.get('topic')=='workforce'
                    and r.get('direction') in ('adverse','mixed')),None),
                review_count=len(result['review']),
                sec_status=row['sec_status'],financial_period=row['financial_period'],**packet['draft'])
        batch[key] = packet
    if set(previews)!=set(PILOT) or sum('draft' in r for r in batch.values())!=10:
        raise ValueError('Pilot roster changed')
    return batch, [previews[k] for k in PILOT]
