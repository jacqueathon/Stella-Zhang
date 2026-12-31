import {escapeHtml as esc} from './core.mjs';
import {classifyTitle} from './discovery-functions.mjs';
import {jobCounts} from './progress.mjs';
import {localDay, taskCounts, validDueDate} from './tasks.mjs';

const date=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const count=(n,label)=>n+' '+label+(n===1?'':'s');
const be=n=>n===1?'is':'are';
const text=value=>typeof value==='string' && value.trim();
const short=s=>{
  const chars=Array.from(s);
  return chars.length>76?chars.slice(0,75).join('')+'…':s;
};
function item(title,note,action,label,params={}){
  const attrs=Object.entries(params).map(([key,value])=>' data-'+key+'="'+esc(value)+'"').join('');
  return '<li><div><strong>'+esc(title)+'</strong><small>'+esc(note)+'</small></div>'+
    '<button type="button" data-action="'+action+'"'+attrs+'>'+esc(label)+'</button></li>';
}

// Use one visible sample at a time. Never add board matches to the local
// catalogue totals, or label demo data as recent.
function marketItems(ctx,rows,observations,now){
  const recent=(stamp,hours)=>Date.parse(stamp)<=now&&now-Date.parse(stamp)<hours*3600000;
  const local=ctx.demo?[]:rows.filter(r=>text(r?.title)&&text(r.employer)&&recent(r.observed,48));
  const jobs=local.length?local:(ctx.matches||[]).filter(r=>text(r?.title)&&text(r.company)&&(ctx.demo||recent(r.checked,24)));
  const source=local.length?'local':ctx.demo?'archived':'matched';
  const name=j=>local.length?j.employer:j.company;
  const employers=new Map(),fields=new Map();
  for(const job of jobs){
    employers.set(name(job),(employers.get(name(job))||0)+1);
    for(const field of classifyTitle(job.title).functions){
      if(!fields.has(field))fields.set(field,[]);
      fields.get(field).push(job);
    }
  }
  const preferred=classifyTitle(ctx.profile?.focus).functions;
  const [field,roles]=[...fields].sort(([a,x],[b,y])=>
    Number(preferred.includes(b))-Number(preferred.includes(a))||y.length-x.length)[0]||[];
  const [company,n]=[...employers].sort((a,b)=>b[1]-a[1])[0]||[];
  const listings=count(jobs.length,source+' listing');
  const titleMix=roles?item(ctx.demo?'The archive includes “'+short(roles[0].title)+'” at '+short(name(roles[0])):
    short(name(roles[0]))+' listed “'+short(roles[0].title)+'”',
    jobs.length===1?'The job title suggests a role in '+field+'. Check the duties for details.':
      'Based on job titles, '+roles.length+' of '+listings+' '+(roles.length===1?'falls':'fall')+' under '+field+'.',
    'radar-jobs','See example',{company:name(roles[0]),keywords:roles[0].title.slice(0,100).replace(/[\uD800-\uDBFF]$/,'')}):
    item('Search beyond one job title','Try “analyst” and “associate” separately, then compare the duties.',
      'radar-jobs','Search roles',{keywords:'analyst'});
  if(company){
    const stamp=ctx.demo?'Check the employer’s site for current vacancies.':'The latest check was on '+date.format(Math.max(...jobs.map(j=>Date.parse(local.length?j.observed:j.checked))))+' UTC.';
    const spread=item(employers.size===1?short(company)+' is the only employer in this sample':
      short(company)+' accounts for '+n+' of the '+listings+' reviewed',
      (employers.size===1?'The sample includes '+listings+'. ':'The sample covers '+count(employers.size,'employer')+'. ')+stamp,
      'radar-jobs','View roles',{company});
    return [titleMix,spread];
  }
  // A missing feed is not a count of zero. Only use confirmed observations.
  const checked=observations.filter(([,o])=>o?.count>0&&o.last&&validDueDate(o.last));
  const coverage=checked.length>1?item('Hiring Radar has local listing data for '+count(checked.length,'employer'),
    'Compare how many roles each employer advertised and when.',
    'radar-open','Check dates',{company:checked[1][0]}):
    item('When do employers advertise the most roles?','Compare quarterly listings in Hiring Radar to spot seasonal patterns.',
      'radar-open','Check timing');
  return [titleMix,coverage];
}

function applicationItem(leads,demo){
  const {active,interviews,jobs}=jobCounts(leads);
  if(active.length)return item('You have '+count(active.length,'active application'),
    interviews?count(interviews,'application')+' '+be(interviews)+' at the interview stage. Prepare one example of your work.':
      'Review the next step for each application in Progress.','nav','View progress',{view:'progress'});
  if(jobs.length)return item('You’ve saved '+count(jobs.length,'job'),
    'Check the original listing for closing dates and requirements.','nav','Review jobs',{view:'progress'});
  return item('Your shortlist starts with one role','Save a job to track your application and next step in Progress.',
    'radar-jobs',demo?'Sample jobs':'Explore jobs');
}

function deadlineItem(tasks,today){
  const dated=tasks.filter(t=>t?.due&&validDueDate(t.due));
  const totals=taskCounts(dated,today);
  if(!totals.open&&tasks.some(t=>t&&!t.completed&&!t.due)){
    return item('Your open tasks have no deadlines','Choose a date for the next task you want to finish.',
      'nav','Open tasks',{view:'tasks'});
  }
  if(!totals.open)return item('Plan this week’s applications','Choose two roles and tailor one example to each.',
    'plan-week','Review plan');
  const due=totals.overdue||totals.today;
  const title=due?count(due,'task')+' '+be(due)+(totals.overdue?' overdue':' due today'):
    'Your next deadline is '+date.format(Date.parse(dated.filter(t=>!t.completed).map(t=>t.due).sort()[0]));
  const hint=totals.overdue&&totals.today?count(totals.today,'other task')+' '+be(totals.today)+' due today. Check what needs your attention first.':
    totals.overdue?'Reschedule any tasks you still plan to complete.':
    totals.today?'Start with the most urgent item on your list.':'You have '+count(totals.open,'open task')+' with a deadline. Set aside time for the first one.';
  return item(title,hint,'nav','Open tasks',{view:'tasks'});
}

function eventItem(event,today){
  if(text(event?.id)&&text(event.title)&&event.date&&validDueDate(event.date)&&event.date>=today){
    const when=event.date===today?'today':date.format(Date.parse(event.date));
    return item(short(event.title)+' is scheduled for '+when,
      'Confirm the time and location with the organiser before you attend.',
      'event-dossier','View event',{id:event.id});
  }
  return item('Turn a company update into an interview question','Pick a recent announcement and ask “How has this changed the team’s priorities?”',
    'atlas','Company Insights');
}

// Counts only for private tasks and applications. No notes or task titles.
export function extraBriefs(ctx,rows=[],observations=[],now=Date.now()){
  const today=localDay(new Date(now));
  return [...marketItems(ctx,rows,observations,now),applicationItem(ctx.leads||{},ctx.demo),
    deadlineItem(ctx.tasks||[],today),eventItem(ctx.event,today)];
}
