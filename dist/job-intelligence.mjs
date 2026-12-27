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
const themes={
  paid: [/paid media|performance marketing/i,/campaign|attribution|paid media|ad spend/i,
   'work out which campaigns earn their budget','a campaign where your analysis changed how you spent the next dollar','Which decision about ad spend takes the team too long today?'],
  recruiting: [/marketing|brand|talent acquisition/i,/recruitment marketing|employer brand|talent acquisition/i,
   'turn interest in the company into qualified applicants','a campaign where you measured how many people went from seeing a message to taking action','Which roles are hardest to attract the right applicants for?'],
  internal: [/internal communications|employee communications/i,/employees|internal communications/i,
   'help employees act on changes across teams','a change you explained and how you checked that people understood it','Which message do people struggle to act on today?'],
  presales: [/pre.sales|sales engineer|growth solutions/i,/RFP|pre.sales|discovery/i,
   'turn a client’s business problem into a convincing technical proposal','a client conversation that changed your recommendation','Where do promising deals most often get stuck?'],
  marketing: [/marketing|brand|advertis|content|growth/i,/audience|brand|campaign|content|acquisition|marketing/i,
   'figure out which messages get customers to act','a campaign you improved and the customer behaviour that changed','Which audience is hardest to reach right now?'],
  ai: [/AI platform|machine learning|AI engineer/i,/latency|evaluation|retrieval|production/i,
   'make AI tools reliable enough for daily use','a failure you diagnosed and the improvement you measured','Which production failure costs the team the most time?'],
  analytics: [/analyst|analytics|data|business intelligence/i,/reporting|dashboard|metrics|insight|analysis/i,
   'turn scattered data into decisions people can trust','a decision someone changed after seeing your analysis','Which decision needs better data first?'],
  sales: [/sales|account executive|business development/i,/pipeline|revenue|customer|client/i,
   'move promising conversations towards revenue','a deal you helped move forward by solving a buyer’s problem','Where do prospects usually drop out?'],
  finance: [/finance|accounting|FP&A|accountant/i,/budget|forecast|variance|reconcil/i,
   'catch gaps between plans and actual results earlier','a variance you traced to its cause and the action that followed','Which assumptions are hardest to forecast?'],
  quality: [/manufactur|quality|production|technician|test engineer/i,/defect|test|yield|inspection|quality/i,
   'catch problems before they slow production','a recurring fault you solved and the time or waste you saved','Where does the team see the most rework?'],
  software: [/software|developer|platform|infrastructure/i,/service|deploy|system|integration/i,
   'keep systems dependable as requirements change','a system you improved and what users noticed afterwards','Which part of the system slows releases down?'],
  operations: [/supply|procurement|logistics|operations/i,/supplier|delivery|inventory|schedule/i,
   'spot delivery risks before they disrupt the schedule','a delay you prevented and how you spotted it','Where do handoffs tend to break down?'],
  design: [/design/i,/prototype|user research|user experience/i,
   'test design choices before committing to a build','a prototype you changed after user feedback','What assumption would you want me to test first?'],
  engineering: [/engineer/i,/design|validation|testing|integration/i,
   'find design issues before they become expensive to fix','a design trade-off you tested and what the evidence changed','What is the biggest risk before the next milestone?']
};

// Interpret only a current editorial note and a matching task in the posting.
// The alternative is a question to investigate, never an assertion about headcount.
function analysis(context,theme,description){
  if(!theme)return null;
  if(context?.source==='TIKR'&&theme===themes.paid){
    const automated=/automat/i.test(description);
    return {
      lead:'The question for paid media is whether the next advertising dollar brings in a customer who would otherwise have stayed away.',
      thesis:'Slower subscriber growth makes the return on ad spend worth examining. The team may want to separate sign-ups driven by advertising from people who would have joined anyway.'+
        (automated?' The emphasis on automation could help the team make that call sooner.':''),
      alternative:'The figures cover all consumer additions. They don’t isolate paid channels. A shift in organic demand could produce the same slowdown even if ads were working well.',
      watch:'I’d compare the cost of acquiring a paying customer across channels, then check it against a group that saw no ads. That would tell me whether to change the budget or improve measurement.',
      ask:'Which decision about ad spend would change if you could measure how many customers would have signed up anyway?'
    };
  }
  if(context?.source==='Investor results'&&(theme===themes.presales||theme===account)){
    const sales=theme===account;
    return {
      lead:'The latest quarter was weaker than the year so far. I’d find out where the next dollar of advertiser spend is expected to come from.',
      thesis:sales?'An account team could grow revenue by winning new advertisers or by earning a larger share of existing budgets. Those paths reward different skills, even under the same title.':'For advertisers weighing up a purchase, the team may need to show how a campaign would improve results before asking for a larger budget. That makes the ability to design a convincing trial especially relevant.',
      alternative:'One quarter can look weak if customers move spending between periods. The revenue figures alone can’t tell us whether advertisers are leaving, spending less or simply buying later.',
      watch:'I’d look for the next results to separate changes in customer numbers from changes in spend per customer. If customers stay but spend less, I’d put more weight on proving the value of each campaign.',
      ask:sales?'How much of the target comes from new advertisers versus growth in existing accounts?':'What evidence do advertisers need from a trial before they commit more budget?'
    };
  }
  if(context?.source==='Anduril'&&theme===themes.recruiting)return {
    lead:'For this role, the interesting question is whether recruitment marketing can change who applies.',
    thesis:'As programmes move into delivery, attracting specialists could become a constraint. This post could help turn interest in the company into qualified applicants for harder-to-fill roles.',
    alternative:'A contract ceiling is the most the customer can spend under the agreement. It does not tell us how much work has been ordered or which teams will staff it.',
    watch:'I’d look for repeated openings in the same specialism and ask how many applicants reach interview. A large audience with few qualified applicants would point to targeting as the first thing to test.'
  };
  if(context?.source==='Mach Industries'&&theme===themes.ai)return {
    lead:'The key question is how the team would spot an AI failure before it affects production.',
    thesis:'As production scales, an unreliable tool can disrupt more work. '+(/monitor/i.test(description)?'The monitoring work in this posting could help catch errors earlier.':'I’d explore how the team tests reliability before releasing a change.'),
    alternative:'Funding makes investment possible. It does not establish that this team owns manufacturing systems or that the role was created for the expansion.',
    watch:'Ask which workflows rely on the tool today. For a live system, prepare an example about detecting failures. For a prototype, show how you decided it was ready for use.'
  };
  if(context?.source==='Rocket Lab'&&/launch|flight|mission/i.test(description)&&[themes.quality,themes.operations,themes.engineering].includes(theme))return {
    lead:'The first flight answers whether delivery has started. The next question is whether the process can be repeated on schedule.',
    thesis:'This team could help '+theme[2]+'. A delay that looks small on one mission could matter more across several launches.',
    alternative:'The contract spans multiple flights. They may be spaced far enough apart for existing teams to handle them, and this posting may serve another programme.',
    watch:'I’d compare upcoming mission dates with the time needed to prepare each flight. Overlapping deadlines would make your experience managing trade-offs particularly useful.'
  };
  return null;
}

const account=[/account (manager|executive)|client partner/i,/client|advertiser|customer|renewal|revenue|portfolio/i,
  'decide where to spend time winning new business and where to deepen existing relationships',
  'an account where you identified a customer need and measured the result',
  'How do you split time between winning new customers and growing existing accounts?'];

// A second interpretation and an observable test for roles without a direct news link.
const alternatives=new Map([
  [themes.paid,['A cheaper sign-up can still cost more per paying customer if fewer people convert.','Compare cost per paying customer across channels before recommending a budget change.']],
  [themes.recruiting,['More applications can leave a team with the same number of qualified candidates.','Compare the share reaching interview across sources before recommending a campaign.']],
  [themes.internal,['A message can reach everyone and still leave the next step unclear.','Check whether employees completed the action the message asked for.']],
  [themes.presales,['A deal can stall because the buyer doubts the value or because integration looks difficult.','Ask which objection most often stops a trial from becoming a contract.']],
  [themes.marketing,['A campaign can attract more clicks without changing purchases.','Compare conversion and repeat behaviour for similar audiences before claiming an improvement.']],
  [themes.ai,['A model that performs well in testing can still fail on unusual requests.','Ask which errors matter most and how the team finds them after launch.']],
  [themes.analytics,['A request for another dashboard can mean people lack data or disagree about what the numbers mean.','Ask two teams to define the same metric. Different answers would make definitions the first priority.']],
  [themes.sales,['A thin sales pipeline and a low conversion rate call for different approaches.','Ask where the biggest drop occurs between first contact and signed contracts.']],
  [themes.finance,['An apparent budget overrun can reflect a timing difference or a lasting change in costs.','Separate one-off payments from recurring costs before revising the forecast.']],
  [themes.quality,['More reported faults could reflect better inspection or a real change in quality.','Compare defect rates under the same inspection method and track rework per unit.']],
  [themes.software,['Slow releases can reflect testing delays or time spent recovering from failures.','Compare time waiting for review with time spent fixing failed deployments.']],
  [themes.operations,['A late delivery could start with a supplier delay or an internal handoff.','Trace one order from request to arrival and identify where it spent the most time waiting.']],
  [themes.design,['People may abandon a task because the interface is unclear or the task no longer seems worthwhile.','Watch where users stop and ask what they expected to happen next.']],
  [themes.engineering,['A failed test can reflect a design problem or a test that misses real operating conditions.','Compare the test environment with field conditions before proposing a redesign.']],
  [account,['An account target can depend on winning new customers or on retaining existing ones.','Ask how renewals and new business contribute to the target. Choose an example that matches the larger share.']]
]);

export function advice(title,description,skills=[],context=null){
  const theme=[account,...Object.values(themes)].find(([role,task])=>role.test(title)&&task.test(description));
  const [, ,goal,proof,ask]=theme||[];
  const overlap=skills.filter(s=>typeof s==='string' && s.length<=50 && s.trim()).slice(0,3);
  const tools=overlap.length?new Intl.ListFormat('en',{type:'conjunction'}).format(overlap):'';
  let hypothesis=goal?'My read is that the team may need someone to '+goal+'.':'I’d ask what changed on the team before assuming this is a new position.';
  const view=analysis(context,theme,description);
  const [alternative,watch]=alternatives.get(theme)||[];
  if(view)hypothesis=view.thesis;

  let fit=tools?'Your profile and the posting both mention '+tools+'. '+(proof?'Could you walk the team through '+proof+'?':'Pick one of those skills and show what you changed with it.'):
    proof?'Can you think of '+proof+'? I’d lead with that.':'Pick one responsibility below and think of a result you can show for similar work.';
  if(theme===themes.paid&&overlap.some(s=>/^(SQL|Python|Tableau|Power BI)$/i.test(s))){
    fit='You’ve listed '+tools+'. I’d show how you could connect campaign spend to sign-ups, then explain which channel you’d back with the next $1,000.';
  }
  if(!theme&&!tools)fit='I don’t have a clear skill match here. Compare your last project with the first responsibility before deciding whether to pursue this.';
  return {hypothesis,fit,lead:view?.lead,alternative:view?.alternative||alternative,watch:view?.watch||watch,ask:view?.ask||ask||'What problem would you want me to solve in my first month?'};
}

export function paragraph(label,text){
  return '<p><strong>'+esc(label)+'</strong> '+esc(text)+'</p>';
}
