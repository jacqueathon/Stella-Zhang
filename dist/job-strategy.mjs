import {escapeHtml as esc} from './core.mjs';

// Match action and object in the same duty. A qualification or a company activity
// is not a task assigned to the applicant. Never infer seniority from the title.
const recurring=[
  [/^(?:prepare|build|maintain|update|refresh|automate|produce|create|manage|monitor|review|track|report on)\b.*\b(?:reports?|reporting|dashboards?|metrics|kpis?)\b/i,
    'keeping reports and metrics reliable','Show how you caught an error, checked the underlying data and explained what changed before someone acted on it.',
    /^(sql|python|tableau|power bi|excel|bigquery|data analysis|data visuali[sz]ation)$/i],
  [/^(?:track|monitor|optimise|optimize|analyse|analyze|review|manage)\b.*\b(?:ad spend|campaigns?|paid media|conversion rates?|campaign performance)\b/i,
    'checking campaign performance','Walk through a change in conversion or cost per acquisition and how you decided whether to intervene.',
    /^(google ads|meta ads|google analytics|ga4|paid media|performance marketing|excel)$/i],
  [/^(?:write|edit|publish|schedule|maintain|update|create|review)\b.*\b(?:posts?|content|newsletters?|emails?|copy|editorial calendar)\b/i,
    'producing and maintaining content','Bring a before-and-after example and explain how audience behaviour informed the edit.',
    /^(copywriting|content marketing|social media|email marketing|seo)$/i],
  [/^(?:maintain|update|track|manage|respond to|resolve|triage|handle)\b.*\b(?:tickets?|requests?|enquiries|inquiries|crm|records?)\b/i,
    'keeping requests or records up to date','Pick a case where you spotted an urgent issue and explain how you decided what to handle first.',
    /^(salesforce|hubspot|customer service|crm|zendesk)$/i],
  [/^(?:review|test|debug|monitor|maintain|run|perform|investigate)\b.*\b(?:code|tests?|incidents?|defects?|systems?|services?|logs?)\b/i,
    'checking system quality','Show how you reproduced a problem, traced it to its cause and checked the fix.',
    /^(python|javascript|typescript|sql|testing|quality assurance)$/i],
  [/^(?:reconcile|check|review|validate|track|monitor|update)\b.*\b(?:accounts?|invoices?|transactions?|expenses?|inventory|balances?|variances?)\b/i,
    'checking figures for discrepancies','Prepare an example where you traced a discrepancy to its source and explained its impact.',
    /^(excel|sap|accounting|sql|reconciliation)$/i]
];

const larger=[
  [/\b(?:AI|automation|agents?)\b.*\b(?:marketing|campaigns?|paid media)\b|\b(?:marketing|campaigns?|paid media)\b.*\b(?:AI|automation|agents?)\b/i,
    'automation in marketing','Map one campaign from audience selection to reporting. Pick a step to automate, decide what a person should check and compare time saved with errors introduced.'],
  [/\b(?:campaigns?|product launches?|go.to.market|paid media|media budgets?|marketing strategy)\b/i,
    'campaign planning and execution','Prepare a short campaign brief. Name the audience, the budget constraint and the result that would make you move spend to another channel.'],
  [/\b(?:ai|automation|automations|workflows?|agents?|machine learning)\b/i,
    'changing how the team works','Sketch the workflow before and after the change. Explain what you would automate, where you would keep human review and how you would measure errors.'],
  [/\b(?:data infrastructure|analytics strategy|data platform|data pipelines?|reporting frameworks?|measurement strategy)\b/i,
    'designing how teams use data','Choose a metric two teams could define differently. Explain how you would agree on a definition, validate the data and check adoption.'],
  [/\b(?:roadmaps?|launches?|rollouts?|migrations?|architecture|implementation|platforms?|products?)\b/i,
    'delivering a major change','Map the dependencies, identify the riskiest assumption and describe when you would delay the rollout.'],
  [/\b(?:budgets?|forecasts?|financial planning|investment strategy)\b/i,
    'making resource decisions','Bring two scenarios. Identify the assumption that changes your recommendation and what you would protect if funding fell.'],
  [/\b(?:accounts?|partnerships?|territor(?:y|ies)|sales strategy)\b/i,
    'growing or protecting client relationships','Show how you would choose between retaining a customer and pursuing a new one with the same time available.'],
  [/\b(?:teams?|programmes?|programs?|projects?|initiatives?|strategy)\b/i,
    'setting priorities across a team','Use a project where two priorities competed. Explain who made the call, what you contributed and how you judged the outcome.']
];

function duties(description){
  const tasks=[];
  let skip=false;
  for(let line of description.split(/[\r\n]+/)){
    line=line.trim().replace(/^[#*\s]+/,'');
    const start=line.match(/^(?:(?:key|primary|core|job|essential) )?(?:responsibilities|duties|what you(?:['’]ll| will) do|in this role,? you will|day.to.day)\s*(?::|$)/i);
    if(start){skip=false;line=line.slice(start[0].length);}
    else if(/^(?:(?:minimum|basic|required|preferred|desired|additional|technical) )?(?:qualifications|requirements|skills|experience|about us|benefits|what you bring|compensation|perks|who you are|what we offer)\s*(?::|$)/i.test(line))skip=true;
    if(skip)continue;
    for(let part of line.split(/[•●▪◦;]|(?<=[.!?])\s+|\s+and\s+(?=(?:own|lead|direct|support|oversee|drive|maintain|refresh|monitor|track|update|automate|prepare)\b)/i)){
      part=part.trim().replace(/^(?:[-*–]|\d+[.)])\s*/,'').replace(/^(?:you(?: will|['’]ll)|this role will|the successful candidate will)\s+/i,'');
      if(!part||part.length>420||/\b(?:never|not|no|might|may|could|optional|experience with|experience in|years of)\b/i.test(part))continue;
      tasks.push(part.replace(/^(?:daily|weekly|regularly|routinely)\s+/i,''));
    }
  }
  return tasks;
}

const mentions=(text,tool)=>new RegExp('(?:^|[^a-z0-9])'+tool.replace(/[.*+?^$()|[\]\\]/g,'\\$&')+'(?=$|[^a-z0-9])','i').test(text);
const safeSkills=values=>values.filter(x=>typeof x==='string'&&x.trim()&&x.length<=50);

export function strategy(description,skills,other,fit){
  const tasks=duties(description);
  const matched=safeSkills(skills);
  const row=(label,body)=>'<p><strong>'+esc(label)+'</strong> '+esc(body)+'</p>';
  const routine=recurring.find(([pattern])=>tasks.some(t=>pattern.test(t)));
  const leads=tasks.filter(t=>/^(?:own|lead|direct|oversee|spearhead|drive|set|define|be accountable for|design and implement|manage (?:the )?(?:end.to.end|a team|a budget|campaigns))\b/i.test(t)
    && !/^(?:lead generation|lead scoring|lead nurturing|direct mail|direct marketing)\b/i.test(t)
    && !/\b(?:campaign|account|product|team) (?:reporting|metrics|reports?|dashboards?|status updates)\b/i.test(t));
  const assists=tasks.filter(t=>/^(?:assist|support|help|contribute to|partner with|collaborate with)\b/i.test(t));
  const find=lines=>larger.find(([subject])=>lines.some(t=>subject.test(t)));
  const ownership=find(leads);
  const project=ownership||find(assists);
  const familiar=routine&&matched.find(skill=>routine[3].test(skill)&&tasks.some(t=>routine[0].test(t)&&mentions(t,skill)));
  let daily='';
  if(routine){
    const intro=familiar?'Your profile lists '+familiar+', so '+routine[1]+' may feel familiar. ':
      'The posting suggests '+routine[1]+' could be recurring work. ';
    daily=row('Likely day-to-day work',intro+routine[2]);
  }
  const big=project?row(ownership?'Where you may take the lead':'Where you may contribute',
    (ownership?'The wording suggests responsibility for ':'I’d prepare to support ')+project[1]+'. '+
    (ownership?'':'Clarify which decisions would be yours. ')+project[2]):'';
  const candidates=safeSkills(other).filter(s=>!matched.some(x=>x.toLowerCase()===s.toLowerCase()));
  const gap=candidates.find(s=>tasks.some(t=>/^(?:use|work with|write|build|maintain|analyse|analyze|develop|create|prepare|automate|design|monitor|manage|track|produce|own|lead|test|deploy|support|update|refresh|review|run)\b/i.test(t)&&mentions(t,s)));
  let preparation='';
  if(gap){
    const practice=familiar&&/^(power bi|tableau)$/i.test(gap)&&/^(sql|python|excel|tableau|power bi)$/i.test(familiar)?
      'Take a report you can produce in '+familiar+' and rebuild one view in '+gap+'. Check that the totals agree and explain the decision the chart supports.':
      /^(power bi|tableau|excel|sql|python|bigquery)$/i.test(gap)?
      'Use a small public dataset to answer one business question in '+gap+'. Show how you checked the result and what action it supports.':
      'Choose one task from the posting and make a small sample using '+gap+'. Explain your approach and where you would need help.';
    preparation=row('Evidence to strengthen','The posting mentions '+gap+', which I don’t see in your saved skills. If you’ve used it, add a concrete result. Otherwise, '+practice.charAt(0).toLowerCase()+practice.slice(1));
  }else if(ownership){
    preparation=row('Evidence to strengthen','I’d check whether your example shows a decision you personally made. If you supported someone else’s plan, explain your contribution and which decision you’d be ready to take on next.');
  }
  const extra=daily+big+preparation;
  const bridge=routine&&ownership?
    ' Build your interview story around a routine finding that changed a bigger decision. What did you recommend, and how did you check the result?':'';
  return '<section class="z9-strategy"><h5>How you could strategize for this role</h5><p>'+esc(fit+bridge)+'</p>'+
    (extra?'<div class="z9-plan">'+extra+'</div>':'<p>The scope is unclear. Ask which tasks repeat each week and what outcome you would own by the end of your first project.</p>')+'</section>';
}
