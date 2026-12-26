import {escapeHtml as esc} from './core.mjs';

// Editorial notes are employer-specific. Dates are publication dates, never scan dates.
const notes = [
  ['SpaceX','2026-12-15','TIKR','https://www.tikr.com/blog/starlinks-net-adds-slowed-to-about-280000-in-november-from-over-420000-thats-a-problem-for-spacex',
    'According to estimates reported by TIKR, Starlink added 280,000 consumer subscribers in November, down from over 420,000 in October.',
    'Starlink was still growing, but the pace slowed. One month doesn’t establish a trend.', /starlink/i],
  ['Anduril Industries','2026-10-05','Anduril','https://www.anduril.com/news/anduril-continues-to-scale-next-generation-command-and-control-across-the-army',
    'Anduril announced a five-year Army contract worth up to $1.8 billion to take its software into wider use.',
    'That gives the team delivery work to plan for. The contract ceiling doesn’t tell us its hiring budget.'],
  ['The Trade Desk','2026-11-09','Investor results','https://investors.thetradedesk.com/news-and-events/news/news-details/2026/The-Trade-Desk-Reports-Third-Quarter-2026-Financial-Results/default.aspx',
    'The Trade Desk reported Q3 revenue down 0.5% year on year, while revenue for the first nine months rose 4%.',
    'Growth looks uneven. I’d ask how the team plans to keep customers and win more of their ad spend.'],
  ['Mach Industries','2026-09-10','Mach Industries','https://machindustries.com/articles/mach-industries-raises-additional-600-million-to-scale-defense-manufacturing',
    'Mach raised another $600 million to expand production.',
    'The funding gives it room to scale. I’d ask which production bottleneck is most urgent.'],
  ['Rocket Lab','2026-12-18','Rocket Lab','https://rocketlabcorp.com/updates/rocket-lab-launches-first-mission-under-record-266m-contract-with-u-s-space-force/',
    'Rocket Lab reported its first flight under a Space Force contract for 12 launches.',
    'The programme has moved into delivery. I’d watch whether the team can sustain the launch schedule.']
];

const day=86400000;
export function recent(date,days,now){
  const t=Date.parse(date);
  return typeof date==='string' && /^\d{4}-\d\d-\d\d$/.test(date) && Number.isFinite(t) &&
    new Date(t).toISOString().slice(0,10)===date && t<=now && now-t<=days*day;
}
export function companyNote(name,title,now=Date.now()){
  const item=notes.find(([company,date,,,,,scope])=>company===name&&recent(date,120,now)&&(!scope||scope.test(title)));
  if(!item)return null;
  const [,published,source,url,fact,outlook]=item;
  return {published,source,url,fact,outlook};
}
export function activity(data,name,now=Date.now()){
  if(data?.employer!==name||!Array.isArray(data.days))return '';
  const rows=data.days.filter(r=>Array.isArray(r)&&recent(r[0],11,now)&&Number.isSafeInteger(r[1])&&r[1]>0);
  const last=rows.at(-1);
  if(!last||!recent(last[0],4,now))return '';
  const fmt=date=>new Date(date).toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'});
  const [date,n]=last,[prior,old]=rows[0];
  const start='I counted '+n.toLocaleString('en-US')+' active '+(n===1?'listing':'listings')+' on '+fmt(date);
  if(rows.length!==2||Date.parse(date)-Date.parse(prior)!==7*day)return start+'. One snapshot can’t tell us the direction yet.';
  const delta=n-old;
  const change=!delta?'the same number as':Math.abs(delta)+(delta>0?' more than':' fewer than');
  const read=Math.abs(delta)<Math.max(3,old*.05)?'Activity looks broadly steady.':delta>0?'More roles were advertised.':'Fewer roles were advertised.';
  return read+' '+start+', '+change+' on '+fmt(prior)+'.';
}

// Look for the work described in this job. A title alone cannot establish a hiring cause.
const themes=[
  [/paid media|performance marketing/i,/campaign|attribution|paid media|ad spend/i,
   'work out which campaigns earn their budget','a campaign where your analysis changed how you spent the next dollar','Which decision about ad spend takes the team too long today?'],
  [/marketing|brand|talent acquisition/i,/recruitment marketing|employer brand|talent acquisition/i,
   'turn interest in the company into qualified applicants','a campaign where you measured how many people went from seeing a message to taking action','Which roles are hardest to attract the right applicants for?'],
  [/internal communications|employee communications/i,/employees|internal communications/i,
   'help employees act on changes across teams','a change you explained and how you checked that people understood it','Which message do people struggle to act on today?'],
  [/pre.sales|sales engineer|growth solutions/i,/RFP|pre.sales|discovery/i,
   'turn a client’s business problem into a convincing technical proposal','a client conversation that changed your recommendation','Where do promising deals most often get stuck?'],
  [/marketing|brand|advertis|content|growth/i,/audience|brand|campaign|content|acquisition|marketing/i,
   'figure out which messages get customers to act','a campaign you improved and the customer behaviour that changed','Which audience is hardest to reach right now?'],
  [/AI platform|machine learning|AI engineer/i,/latency|evaluation|retrieval|production/i,
   'make AI tools reliable enough for daily use','a failure you diagnosed and the improvement you measured','Which production failure costs the team the most time?'],
  [/analyst|analytics|data|business intelligence/i,/reporting|dashboard|metrics|insight|analysis/i,
   'turn scattered data into decisions people can trust','a decision someone changed after seeing your analysis','Which decision needs better data first?'],
  [/sales|account executive|business development/i,/pipeline|revenue|customer|client/i,
   'move promising conversations towards revenue','a deal you helped move forward by solving a buyer’s problem','Where do prospects usually drop out?'],
  [/finance|accounting|FP&A|accountant/i,/budget|forecast|variance|reconcil/i,
   'catch gaps between plans and actual results earlier','a variance you traced to its cause and the action that followed','Which assumptions are hardest to forecast?'],
  [/manufactur|quality|production|technician|test engineer/i,/defect|test|yield|inspection|quality/i,
   'catch problems before they slow production','a recurring fault you solved and the time or waste you saved','Where does the team see the most rework?'],
  [/software|developer|platform|infrastructure/i,/service|deploy|system|integration/i,
   'keep systems dependable as requirements change','a system you improved and what users noticed afterwards','Which part of the system slows releases down?'],
  [/supply|procurement|logistics|operations/i,/supplier|delivery|inventory|schedule/i,
   'spot delivery risks before they disrupt the schedule','a delay you prevented and how you spotted it','Where do handoffs tend to break down?'],
  [/design/i,/prototype|user research|user experience/i,
   'test design choices before committing to a build','a prototype you changed after user feedback','What assumption would you want me to test first?'],
  [/engineer/i,/design|validation|testing|integration/i,
   'find design issues before they become expensive to fix','a design trade-off you tested and what the evidence changed','What is the biggest risk before the next milestone?']
];

export function advice(title,description,skills=[],context=null){
  const theme=themes.find(([role,task])=>role.test(title)&&task.test(description));
  const [, ,goal,proof,ask]=theme||[];
  const overlap=skills.filter(s=>typeof s==='string' && s.length<=50 && s.trim()).slice(0,3);
  const tools=overlap.length?new Intl.ListFormat('en',{type:'conjunction'}).format(overlap):'';
  let hypothesis=goal?'My read is that the team may need someone to '+goal+'.':'I’d ask what changed on the team before assuming this is a new position.';
  if(context && goal){
    if(context.source==='TIKR'&&theme===themes[0])hypothesis='With subscriber growth slowing, the team may want to see which ads lead to paying customers. '+(/automat/i.test(description)?'The posting’s focus on automation suggests they want that answer faster.':'');
    if(context.source==='Anduril'&&theme===themes[1])hypothesis='As programmes move into delivery, recruiting the right specialists can become a bottleneck. This role could help turn brand awareness into qualified applicants.';
    if(context.source==='Mach Industries'&&theme===themes[5])hypothesis='As production scales, small software failures can disrupt more work. The emphasis on monitoring suggests the team may need someone to catch AI errors early.';
    if(context.source==='Investor results'&&theme===themes[3])hypothesis='With revenue growth uneven, the team may need help showing advertisers what they’ll gain before they commit more budget.';
  }

  let fit=tools?'Your profile and the posting both mention '+tools+'. '+(proof?'Could you walk the team through '+proof+'?':'Pick one of those skills and show what you changed with it.'):
    proof?'Can you think of '+proof+'? I’d lead with that.':'Pick one responsibility below and think of a result you can show for similar work.';
  if(theme===themes[0]&&overlap.some(s=>/^(SQL|Python|Tableau|Power BI)$/i.test(s))){
    fit='You’ve listed '+tools+'. I’d show how you could connect campaign spend to sign-ups, then explain which channel you’d back with the next $1,000.';
  }
  if(!theme&&!tools)fit='I don’t have a clear skill match here. Compare your last project with the first responsibility before deciding whether to pursue this.';
  return {hypothesis,fit,ask:ask||'What problem would you want me to solve in my first month?'};
}

export function paragraph(label,text){
  return '<p><strong>'+esc(label)+'</strong> '+esc(text)+'</p>';
}
