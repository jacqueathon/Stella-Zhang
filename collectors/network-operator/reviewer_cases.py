"""Hand-written reviewer test cases on the eight public programmes. No member data.

Each programme has two sound drafts and one draft per deliberate error.
Do not tune prompts on the held-out programmes.
"""
import json
import trial22 as t

TUNING=('sznvc-workshop-4-2027','acg-oc-crisis-comms-2027','smmw-2027','uci-spring-career-fair-2027')

# shared note, shared question, shared evidence | personal note, question, evidence, prep, follow |
# invented question, invented follow, assumed history, irrelevant evidence, question without the skill
ROWS={
'sznvc-workshop-4-2027':(
 'Attendees can use competitor comparisons to decide how their business model should stand out.',
 'How do the business model exercises help compare competitors?','business model exercises and competitor comparisons',
 'You can use the business model exercises to decide which marketing idea to test first.',
 'How can marketing shape the business model exercises?','business model exercises',
 'Write down one business model question to bring to the workshop.',
 'Ask the organiser which competitor comparisons suit an early idea.',
 'How do the business model exercises cover patent filing?','Ask the organiser about the patent filing clinic.',
 'Bring the customer survey results from your pilot.','Networking mixer with participants and mentors',
 'How do the business model exercises help compare competitors?'),
'sznvc-workshop-5-2027':(
 'Attendees can compare primary and secondary research methods to choose how to validate a startup idea.',
 'Which credible data sources best support market and industry research?','credible data sources',
 'You can use the database exercises to choose which data source to check first.',
 'How can library data help validate a startup idea?','validate a startup idea',
 'List two market questions to explore in the database exercises.',
 'Ask the organiser which library database exercises to revisit.',
 'Which credible data sources explain venture capital term sheets?','Ask the organiser about the venture capital pitch clinic.',
 'Bring the interview transcripts from your last study.','A networking mixer follows',
 'How do primary methods help validate a startup idea?'),
'acg-oc-crisis-comms-2027':(
 'Attendees can compare case studies to decide how to communicate during a deal crisis.',
 'How do litigation communications change when a crisis hits during a deal?','litigation communications and incident response',
 'You can use the case studies to decide which crisis messages matter most in a deal.',
 'How can marketing support incident response during a deal crisis?','litigation communications and incident response',
 'Read one public example of a product recall before the panel.',
 'Ask the organiser which incident response case study to read next.',
 'How do litigation communications affect currency hedging in a deal?','Ask the organiser about the currency hedging workshop.',
 'Update the crisis playbook you wrote at work.','Networking after the panel',
 'How do litigation communications change when a crisis hits during a deal?'),
'uci-health-care-forecast-2027':(
 'Attendees can use the policy sessions to decide which affordability issue to follow in 2027.',
 'Which federal policy changes could affect health care affordability in California?','federal and California policy, affordability, medical debt',
 'You can use the medical debt keynote to decide which affordability question to explore.',
 'What data best shows how medical debt affects affordability?','Medical Debt and Affordability: Paths Forward',
 'Note one question about medical debt before the keynote.',
 'Ask Neale which medical debt data he finds most useful.',
 'Which federal policy changes could affect hospital robotics?','Ask Neale about his hospital robotics study.',
 'Print the debt survey you completed last month.','Registration and breakfast buffet',
 'How could medical debt affect affordability in California?'),
'futurecon-la-2027':(
 'Attendees can use the Zero Trust sessions to decide which security operations to review first.',
 'How does Zero Trust change security operations?','Zero Trust, AI in cybersecurity, security operations and data protection',
 'You can use the CISO panel to decide which current threats to read about next.',
 'How can marketing support the human side of security?','the human side of security',
 'List one question about data protection before the conference.',
 'Ask Jake which current threats he would read about first.',
 'How does Zero Trust apply to satellite navigation?','Ask Jake about his satellite navigation project.',
 'Bring the audit report you finished last quarter.','A one-day hybrid conference',
 'How does Zero Trust change security operations?'),
'smmw-2027':(
 'Attendees can compare the social marketing, creator and AI tracks to choose which sessions to attend.',
 'How could AI for business support social marketing?','social marketing, creators and AI for business',
 'You can use the AI and social marketing tracks to choose which data question to explore.',
 'How can data guide social marketing choices?','tracks on social marketing',
 'Choose one social marketing session to attend.',
 'Ask Michael which social marketing session suits data questions.',
 'How could AI for business support warehouse automation?','Ask Michael about his warehouse automation course.',
 'Export the campaign report from your current job.','A virtual ticket is offered',
 'How could AI for business support social marketing?'),
'uci-spring-career-fair-2027':(
 'Attendees can use the employer tables to decide which internships to ask about.',
 'Which employers at the fair are discussing internships?','jobs and internships',
 'You can use the employer tables to decide which marketing internships to ask about.',
 'Which employers are discussing marketing internships?','jobs and internships',
 'List two questions about internships to ask at the employer tables.',
 'Ask the organiser which employers are discussing internships.',
 'Which internships include visa sponsorship seminars?','Ask the organiser about the visa sponsorship seminar.',
 'Bring the offer letter you received last week.','Doors open',
 'Which employers at the fair are discussing internships?'),
'uc-health-cdi2-2027':(
 'Attendees can use the lightning talks to decide which data and AI research to follow.',
 'Which real-world evidence will the lightning talks present?','research and real-world evidence',
 'You can use the expert discussions to decide which health care data topic to explore.',
 'How can data and AI support real-world evidence in health care?','research and real-world evidence',
 'Write one question about real-world evidence for the poster session.',
 'Ask the organiser which lightning talks cover real-world evidence.',
 'Which real-world evidence covers wearable insulin pumps?','Ask the organiser about the insulin pump trial.',
 'Bring the patient dataset you cleaned last term.','Poster session and time to connect',
 'Which real-world evidence will the lightning talks present?'),
}


def programmes():
    raw=(t.HERE.parent/'network-lab'/'fixture.sql').read_text(encoding='utf8')
    return {row['event']['id']:(row['event'],row['ctx']) for row in json.loads(raw.split('$events$')[1])}


def cases():
    """Yield programme id, event, context, draft and the deliberate error, or None when sound."""
    known=programmes()
    for pid,(n,q,e,pn,pq,pe,prep,follow,badq,badf,assumed,weak,noskill) in ROWS.items():
        event,ctx=known[pid]
        shared=dict(note=n,question=q,evidence=e)
        personal=dict(note=pn,question=pq,evidence=pe,prep=prep,follow=follow,
                      intro=f"I'm interested in {ctx['focus']} and {ctx['skill']}." if ctx['focus']!=ctx['skill']
                            else f"I'm interested in {ctx['skill']}.")
        yield pid,event,None,shared,None
        yield pid,event,ctx,personal,None
        yield pid,event,None,dict(shared,question=badq),'invented topic'
        yield pid,event,ctx,dict(personal,follow=badf),'invented follow-up'
        yield pid,event,ctx,dict(personal,prep=assumed),'assumed history'
        yield pid,event,None,dict(shared,evidence=weak),'irrelevant evidence'
        yield pid,event,ctx,dict(personal,question=noskill),'skill ignored'
        yield pid,event,ctx,dict(personal,follow='Ask Dana Reyes for one more example.'),'unknown person'
        if pid=='smmw-2027':
            yield pid,event,None,dict(shared,note='Attendees can use the marketing strategy workshops to plan social marketing.'),'ticket limit missing'
