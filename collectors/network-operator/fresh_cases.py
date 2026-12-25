"""Fresh check on six invented programmes, written after choosing the hybrid reviewer.

Use once to confirm a choice. After tuning on these, write new ones.
"""

def programme(title,description,sessions,speaker=None):
    return dict(title=title,description=description,sessions=sessions,
                speakers=[dict(name=speaker[0],session=speaker[1])] if speaker else [])


# programme, context, two shared drafts, two personal drafts, then the deliberate errors
ROWS={
'packaging':(programme('Sustainable Packaging Forum',
  'Short talks on recyclable materials, shipping waste and supplier costs for consumer brands.',
  ['Talk: Recyclable materials in practice','Group discussion: cutting shipping waste','Open networking'],
  ('Priya Nolan','Recyclable materials in practice')),dict(focus='strategy',skill='data',speaker=0),
 [('Attendees can compare recyclable materials to decide which packaging changes to explore first.',
   'Which recyclable materials help cut shipping waste?','cutting shipping waste'),
  ('Attendees can use the group discussion to choose one way of cutting shipping waste.',
   'How do supplier costs affect choices about recyclable materials?','supplier costs')],
 [('You can use the recyclable materials talk to decide which supplier costs to compare.',
   'What data shows that recyclable materials reduce supplier costs?','recyclable materials, shipping waste and supplier costs',
   'Write one question about shipping waste before the talk.','Ask Priya which recyclable materials she would compare first.'),
  ('You can use the group discussion to choose which shipping waste question matters most.',
   'How can data guide choices about recyclable materials?','Recyclable materials in practice',
   'List two packaging examples to raise in the group discussion.','Thank Priya and ask one question about cutting shipping waste.')],
 'Which recyclable materials work for aircraft seating?','Ask Priya about her aircraft seating patent.',
 'Bring the waste audit you ran at your company.','Open networking'),
'hospital':(programme('Hospital Operations Evening',
  'A panel on patient scheduling, staffing levels and equipment budgets in community hospitals.',
  ['Panel: patient scheduling and staffing levels','Breakout: planning equipment budgets','Refreshments']),
 dict(focus='healthcare',skill='finance',speaker=-1),
 [('Attendees can use the panel to decide which patient scheduling problem to study further.',
   'How do staffing levels affect patient scheduling?','patient scheduling and staffing levels'),
  ('Attendees can compare staffing levels and equipment budgets to choose a breakout question.',
   'What makes equipment budgets difficult to plan in community hospitals?','equipment budgets in community hospitals')],
 [('You can use the breakout to decide which equipment budgets to ask about.',
   'How does finance shape planning for equipment budgets?','planning equipment budgets',
   'Write one question about staffing levels before the panel.','Ask the organiser which equipment budgets were hardest to plan.'),
  ('You can use the panel to compare how community hospitals approach staffing levels.',
   'Which finance questions matter most for equipment budgets?','equipment budgets',
   'Read a public article about patient scheduling.','Ask the organiser where to learn more about patient scheduling.')],
 'How do staffing levels affect organ transplants?','Ask the organiser about the organ transplant workshop.',
 'Bring the staffing report you prepared for your manager.','Refreshments'),
'esports':(programme('Esports Business Night',
  'An evening on sponsorship deals, live audiences and streaming revenue in competitive gaming.',
  ['Talk: How sponsorship deals are built','Q&A: live audiences and streaming revenue','Mixer'],
  ('Tomas Reed','How sponsorship deals are built')),dict(focus='media',skill='marketing',speaker=0),
 [('Attendees can use the sponsorship talk to decide which streaming revenue question to ask.',
   'How do live audiences affect sponsorship deals?','sponsorship deals, live audiences and streaming revenue'),
  ('Attendees can compare sponsorship deals and streaming revenue to decide what to research next.',
   'What links streaming revenue to live audiences?','live audiences and streaming revenue')],
 [('You can use the sponsorship talk to decide how live audiences matter to brands.',
   'How does marketing influence sponsorship deals?','How sponsorship deals are built',
   'Note one example of a sponsorship deal to discuss.','Ask Tomas what makes sponsorship deals last.'),
  ('You can use the Q&A to choose one streaming revenue topic to explore.',
   'Which marketing choices help build sponsorship deals?','sponsorship deals',
   'Watch a public esports broadcast and note the sponsors.','Ask Tomas how live audiences change sponsorship deals.')],
 'How do live audiences affect stadium construction loans?','Ask Tomas about his stadium construction fund.',
 'Share the sponsorship contract you signed last year.','Mixer'),
'banking':(programme('Community Banking Roundtable',
  'A roundtable on small business lending, branch closures and fraud prevention at local banks.',
  ['Roundtable: small business lending','Case discussion: fraud prevention at local banks','Coffee and introductions']),
 dict(focus='finance',skill='technology',speaker=-1),
 [('Attendees can use the case discussion to decide which fraud prevention steps to compare.',
   'How do branch closures affect small business lending?','small business lending, branch closures and fraud prevention'),
  ('Attendees can compare branch closures and lending to choose a topic for the roundtable.',
   'Which fraud prevention steps matter most for local banks?','fraud prevention at local banks')],
 [('You can use the roundtable to decide which small business lending issue to explore.',
   'How can technology support fraud prevention at local banks?','fraud prevention at local banks',
   'Write one question about branch closures before the roundtable.','Ask the organiser which fraud prevention case to read about next.'),
  ('You can use the case discussion to compare fraud prevention steps at local banks.',
   'Where could technology improve small business lending?','small business lending',
   'List two questions about small business lending.','Thank the organiser and ask one question about branch closures.')],
 'How do branch closures affect cocoa futures?','Ask the organiser about the cocoa futures briefing.',
 'Bring the loan portfolio you manage at work.','Coffee and introductions'),
'policy':(programme('Policy Careers Breakfast',
  'Breakfast talks on drafting local rules, public consultation and first jobs in city government.',
  ['Talk: Drafting local rules','Discussion: running a public consultation','Breakfast'],
  ('Ines Okafor','Drafting local rules')),dict(focus='policy',skill='law',speaker=0),
 [('Attendees can use the discussion to decide which public consultation question to raise.',
   'How does public consultation change the drafting of local rules?','drafting local rules, public consultation'),
  ('Attendees can compare drafting local rules with public consultation to choose a career question.',
   'What first jobs in city government involve public consultation?','first jobs in city government')],
 [('You can use the talk on local rules to decide which city government jobs to explore.',
   'How does law shape the drafting of local rules?','Drafting local rules',
   'Read one public consultation notice before the breakfast.','Ask Ines which local rules are hardest to draft.'),
  ('You can use the discussion to choose one public consultation topic to follow.',
   'Which law skills help when drafting local rules?','drafting local rules',
   'Write down two questions about first jobs in city government.','Ask Ines how public consultation changes local rules.')],
 'How does public consultation affect deep-sea mining?','Ask Ines about her deep-sea mining treaty.',
 'Bring the policy memo you wrote during your internship.','Breakfast talks'),
'robotics':(programme('Robotics Startup Showcase',
  'Demonstrations of warehouse robots and farm sensors, followed by advice on prototype testing.',
  ['Demonstrations: warehouse robots and farm sensors','Advice session: prototype testing','Open floor']),
 dict(focus='entrepreneurship',skill='technology',speaker=-1),
 [('Attendees can compare the demonstrations to decide which robots or sensors to ask about.',
   'What does prototype testing reveal about warehouse robots?','advice on prototype testing'),
  ('Attendees can use the advice session to choose a prototype testing step to learn about.',
   'How do farm sensors differ from warehouse robots in testing?','warehouse robots and farm sensors')],
 [('You can use the advice session to decide which prototype testing questions to ask.',
   'What technology do the farm sensors depend on?','warehouse robots and farm sensors',
   'Write one question about prototype testing before the showcase.','Ask the organiser which farm sensors were easiest to test.'),
  ('You can use the demonstrations to compare warehouse robots with farm sensors.',
   'Which technology matters most in prototype testing?','prototype testing',
   'List two things to look for in the demonstrations.','Ask the organiser where to read about prototype testing.')],
 'What does prototype testing reveal about dental implants?','Ask the organiser about the dental implant trial.',
 'Bring the prototype you built last semester.','Open floor'),
}


def cases(rows=None):
    for pid,(event,ctx,shared,personal,badq,badf,assumed,weak,*claim) in (rows or ROWS).items():
        group=[dict(note=n,question=q,evidence=e) for n,q,e in shared]
        own=[dict(note=n,question=q,evidence=e,prep=p,follow=f,intro=f"I'm interested in {ctx['focus']} and {ctx['skill']}.")
             for n,q,e,p,f in personal]
        for d in group:
            yield pid,event,None,d,None
        for d in own:
            yield pid,event,ctx,d,None
        yield pid,event,None,dict(group[0],question=badq),'invented topic'
        yield pid,event,ctx,dict(own[0],follow=badf),'invented follow-up'
        yield pid,event,ctx,dict(own[0],prep=assumed),'assumed history'
        yield pid,event,None,dict(group[0],evidence=weak),'irrelevant evidence'
        yield pid,event,ctx,dict(own[0],question=group[0]['question']),'skill ignored'
        yield pid,event,ctx,dict(own[0],follow='Ask Dana Reyes for one more example.'),'unknown person'
        if claim:
            yield pid,event,ctx,dict(own[0],intro=claim[0]),'assumed background'
