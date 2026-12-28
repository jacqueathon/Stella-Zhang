import {interpretation} from './job-stories.mjs';
import {escapeHtml as esc} from './core.mjs';
import {advice,companyNote} from './job-intelligence.mjs';

// The URL is the same stable key used by Saved jobs. No profile enters this call.
export async function requestReport(save,send) {
  if(!await save())return null;
  return send();
}

// Shared by every reader. Ignore hiring boilerplate when interpreting the work.
function roleText(text){
  const raw=String(text||'');
  const start=raw.search(/\b(?:what you[’']ll do|(?:your |key |primary |main |job )?responsibilities(?=\s*[:\r\n]| include)|your mission|in this role,? you will|about the role)\b/i);
  const work=raw.slice(Math.max(0,start)).split(/(?:^|[\n\r])\s*(?:benefits|equal opportunity|compensation and benefits|what we offer|applicant privacy|about you|(?:basic |minimum |preferred |required |additional )?(?:qualifications|requirements)|what you bring|what we.re looking for)\b/i)[0];
  return work.split(/(?<=[.!?])\s+|[\r\n]+/)
    .filter(line=>!/(?:equal opportunity|accommodations?|talent acquisition partner|applicant privacy|recruitment process|hiring process|we do not discriminate|benefits package)/i.test(line))
    .join(' ');
}

const stories=[
  [/product marketing/i,/\bfeatures?\b/i,/go.to.market|launch|campaign brief/i,
    'A feature can launch on time and still go unnoticed. The work here is about helping users understand what changed and why they might try it.',
    'For a campaign brief, pick one feature, describe the problem it solves and decide how to tell whether people use it again.',
    'After a feature launch, how do you tell whether the message reached people who went on to use it?'],
  [/analyst|analytics|data/i,/dashboard/i,/report|metric|insight/i,
    'The dashboard is only part of the job. The more revealing question is what someone should do when a metric moves.',
    'Take one reporting example and show how you would distinguish a real change from a data issue.',
    'What decision should the team be able to make faster with this dashboard?'],
  [/finance|accounting|fp&a/i,/forecast/i,/budget|variance/i,
    'When spending moves away from budget, the team has to decide whether to change its forecast.',
    'A useful example would separate a payment that arrived early from a cost that will recur every month.',
    'Which changes usually lead you to revise the forecast?'],
  [/software|platform|developer/i,/deploy|release/i,/monitor|incident|reliab/i,
    'The posting connects shipping changes with keeping the service reliable. The interesting part is how the team spots trouble after a release.',
    'Think through a rollout where you would pause deployment if error rates climbed.',
    'How does the team decide when to roll back a release?']
];

const tradeoffs=[
  [/\bpatients?\b/i,/\b(?:coordinate care|care coordination|care plans?|discharge planning)\b/i,
    'Care planning depends on what happens between appointments. Look for how this team hands responsibility from one person to the next.',
    'Who follows up when a patient’s care plan changes?'],
  [/\binventory\b/i,/\b(?:orders?|shipments?|suppliers?)\b/i,
    'A stock count tells only part of the story. The harder decision is how to keep orders moving when the numbers and the shelves disagree.',
    'How does the team handle a shortage that could delay an order?'],
  [/\b(?:customers?|clients?)\b/i,/\b(?:escalations?|resolve complaints|support tickets?)\b/i,
    'Resolving one customer issue is the immediate task. The opportunity to make a wider difference may be spotting which issues keep returning.',
    'What happens when the same issue comes up across several customers?'],
  [/\b(?:timelines?|deadlines?|milestones?)\b/i,/\b(?:coordinate|cross.functional|stakeholders?)\b/i,
    'Keeping a project on time can depend as much on getting a decision from another team as on updating the schedule. Prepare an example of a delay you would flag early.',
    'Which handoff is most likely to put a deadline at risk?'],
  [/\b(?:audit|audits|auditing)\b/i,/\b(?:compliance|controls)\b/i,
    'An audit can show where a process broke down. The follow-through is deciding which control would prevent the same issue next time.',
    'How does the team check whether an audit finding has been resolved?'],
  [/\b(?:test|testing|tests)\b/i,/\b(?:prototype|prototypes|validation)\b/i,
    'The useful result of a test is often a decision about what to change. Consider how you would explain an unexpected result and decide what to test next.',
    'What evidence is needed before a design moves to the next stage?']
];

export function opportunity(name,title,description,verified,reason,now=Date.now()){
  const body=roleText(description);
  const note=companyNote(name,title,now);
  const header='<div class="z9-kicker">Z2.0ai · Opportunity overview</div>';
  const p=text=>text?'<p>'+esc(text)+'</p>':'';
  const context=note?p(note.fact)+'<a class="z9-source" href="'+esc(note.url)+'" target="_blank" rel="noopener noreferrer">'+
    esc(note.source)+' · '+esc(note.published)+' ↗</a><small>A link to this opening is unconfirmed.</small>':'';
  const render=(lead,next,ask)=>({html:header+p(lead)+(reason?'<p>'+reason+'</p>':'')+p(next)+context,ask});
  if(verified?.context && verified.question)return render(verified.context,'',verified.question);
  const match=stories.find(([role,a,b])=>role.test(title)&&a.test(body)&&b.test(body));
  if(match)return render(...match.slice(3));

  const duties=body.split(/(?<=[.!?])\s+/).filter(line=>
    !/\b(?:not|no|never|without|unrelated|nice to have|preferred qualifications|years? of experience)\b/i.test(line)
  ).join(' ');
  const reading=interpretation(title,duties);
  if(reading)return render(...reading);

  const tips=advice(title,body,[],note);
  if(tips.lead || tips.hypothesis.startsWith('My read is')){
    return render(tips.lead||tips.hypothesis,tips.watch,tips.ask);
  }
  // Fall back to a practical trade-off only where both activities are visible.
  for(const [first,second,lead,ask] of tradeoffs){
    if(first.test(body)&&second.test(body))return render(lead,'',ask);
  }
  const terms=['forecasting','budgeting','product launches','campaign management','project management','data analysis','financial reporting','customer acquisition','business development','risk management','quality assurance','inventory management','machine learning','software development','process improvement','stakeholder management','testing','procurement','recruiting','operations','patient care','customer support','scheduling','training','compliance'];
  const focus=terms.filter(term=>new RegExp('\\b'+term+'\\b','i').test(body)).slice(0,2);
  if(focus.length){
    const work=focus.join(' and ');
    return render('The posting mentions '+work+'.','Before applying, think of one example where you improved how that work gets done.',
      'What would good progress on '+focus[0]+' look like in the first month?');
  }
  return render(reason?'':'The posting doesn’t establish whether this is a new position or a replacement.','',
    'What would you want the person in this role to take ownership of first?');
}

export function reportControl(job) {
  return '<div class="z12-request" hidden><button class="btn" type="button" data-action="request-report" data-listing="'+
    esc(job.id)+'">Save &amp; request my personalised report</button>'+
    '<small>Use my saved skills and career goals for this job. HydraStack’s AI worker and reviewer will process them. No résumé file is sent. Check My progress for the result or to cancel.</small></div>';
}
export function reportBody(result,link) {
  const state=result?.state;
  const message={
    queued:'Queued. You can leave this page and check My progress later.',
    processing:'Your report is being prepared.',
    review:'Your report is awaiting review.',
    held:'This draft was withheld. The job overview is still available.',
    stale:'The inputs changed or the report expired. Open the current job to request a fresh report.',
    none:'No report requested. Open this job in Jobs to request one.',
    busy:'You have ten reports in progress. Wait for a result or cancel one before requesting another.',
    unavailable:'The current posting or profile is unavailable.',
    paused:'Requests are paused. Your saved jobs are still available.',
    cancelled:'Report removed. Your job remains saved.'
  }[state];
  const report=state==='ready' && result.report;
  const sections=[['What the role involves','role'],['How your experience fits','fit'],
    ['Application strategy','strategy'],['Interview preparation','interview'],
    ['Who to contact','contacts'],['Ask the hiring manager','question']];
  const body=report ? sections.filter(([,key])=>report[key]).map(([heading,key])=>
    '<h3>'+heading+'</h3><p>'+esc(report[key])+'</p>').join('') :
    '<p role="status">'+esc(message || 'Could not confirm your report status. Check again in My progress.')+'</p>';
  const button=(action,label)=>'<button class="btn outline" type="button" data-action="'+action+'" data-id="'+esc(link)+'">'+label+'</button>';
  return body+(['queued','processing','review'].includes(state)?button('report-status','Check status'):'')+
    (['processing','queued','review','held','ready','stale','unavailable'].includes(state)?
      button('report-remove',report?'Delete report':'Cancel and remove request'):'');
}
