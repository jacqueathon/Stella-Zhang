"""Offline operator tool. Reads analyst notes, never fetches pages."""
import json
import sys
from datetime import date, datetime
from urllib.parse import urlsplit

QUESTIONS = {
'management':'When priorities conflict, who decides what gets dropped? Could you walk me through a recent example?',
'culture':'What happened the last time someone challenged a decision on this team?',
'tools':'What usually slows the team down, and what has changed recently to address it?',
'workload':'During the last busy period, how often did the team work late and what was postponed?',
'schedule':'What does a typical week look like on this team, including office days and work outside normal hours?',
'pay':'How are pay reviews and variable compensation decided for this position?',
'progression':'What did the last person promoted from this role demonstrate, and what coaching did they receive?',
'stability':'How has staffing on this team changed over the past year, and what prompted this opening?',
'change':'When did this team last change priorities or reporting lines, and how did that affect the role?'
}
SPECIAL = {
'Figma':{'tools':'When a new product launches, which sales materials are ready on day one and what does each rep create?'},
'Anduril Industries':{'change':'Which parts of this role have changed since the last reorganisation, if any?',
                      'workload':'How often did this particular team work beyond normal hours in the past month, and what triggered it?'},
'The Trade Desk':{'management':'Which decisions would I own, and which need director or executive approval?'},
'Red Bull':{'workload':'How much of a field sales week goes to reporting compared with customer visits?'},
'DoorDash':{'workload':'How do quarterly targets change when a position on the team is unfilled?'},
'Hadrian':{'workload':'When production deadlines move, what happens to engineering hours and recovery time?'}
}


def prepare(packet, observed):
    names = set(packet['names'])
    if len(names)!=95:
        raise ValueError('Check employer panel')
    out=[]
    seen=set()
    for item in packet['rows']:
        row=dict(item)
        url=urlsplit(row['url'])
        name=row['employer']
        if (name not in names or row['url'] in seen or url.scheme!='https' or
                url.netloc!='www.'+row['site']+'.com' or url.query or url.fragment):
            raise ValueError('Check employer, site or duplicate')
        seen.add(row['url'])
        if row.get('published'):
            stamp=datetime.strptime(row['published'],'%b %d, %Y').date()
            if stamp>observed:
                raise ValueError('Future record')
            row['published']=stamp.isoformat()
        topic=row['topic']
        row['question']=SPECIAL.get(name,{}).get(topic,QUESTIONS.get(topic))
        row['observed']=observed.isoformat()
        out.append(row)
    return out


def insert(rows):
    encoded=json.dumps(rows).encode().hex()
    return f"""with added as (
    insert into z2_workforce.research_notes
    select r.* from jsonb_populate_recordset(null::z2_workforce.research_notes,
    convert_from(decode('{encoded}','hex'),'UTF8')::jsonb) r
    on conflict (url) do nothing returning employer)
    select count(*) added,count(distinct employer) employers from added;"""


if __name__=='__main__':
    print(insert(prepare(json.load(sys.stdin),date.fromisoformat(sys.argv[1]))))
