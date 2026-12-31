import {escapeHtml as esc} from './core.mjs';
import {classifyTitle} from './discovery-functions.mjs';
import {jobCounts} from './progress.mjs';
import {localDay, taskCounts, validDueDate} from './tasks.mjs';

const date=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const count=(n,label)=>n+' '+label+(n===1?'':'s');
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
  const source=local.length?'local':ctx.demo?'sample':'matched';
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
  const titleMix=roles?item(field+' · '+roles.length+' of '+count(jobs.length,source+' title'),
    'Based on title wording. Example · '+short(roles[0].title),
    'radar-jobs','See example',{company:name(roles[0]),keywords:roles[0].title.slice(0,100).replace(/[\uD800-\uDBFF]$/,'')}):
    item('Search beyond one job title','Try “analyst” and “associate” separately, then compare the duties.',
      'radar-jobs','Search roles',{keywords:'analyst'});
  if(company){
    const stamp=ctx.demo?'Archived sample':'Latest check '+date.format(Math.max(...jobs.map(j=>Date.parse(local.length?j.observed:j.checked))))+' UTC';
    const spread=item(count(employers.size,'employer')+' across '+count(jobs.length,source+' advert'),
      short(company)+' accounts for '+n+' of '+jobs.length+' in this sample · '+stamp,
      'radar-jobs','View roles',{company});
    return [titleMix,spread];
  }
  // A missing feed is not a count of zero. Only use confirmed observations.
  const checked=observations.filter(([,o])=>o?.count>0&&o.last&&validDueDate(o.last));
  const coverage=checked.length>1?item(count(checked.length,'employer')+' with local snapshots',
    'Compare the dates and advert counts for these employers in Hiring Radar.',
    'radar-open','Check dates',{company:checked[1][0]}):
    item('Look for seasonal patterns','Check past adverts by quarter. A busy quarter alone cannot predict your chances.',
      'radar-open','Check timing');
  return [titleMix,coverage];
}

function applicationItem(leads,demo){
  const {active,interviews,jobs}=jobCounts(leads);
  if(active.length)return item(count(active.length,'active application'),
    interviews?count(interviews,'application')+' at interview stage. Prepare one example of your work.':
      'Review the next step for each application in Progress.','nav','View progress',{view:'progress'});
  if(jobs.length)return item(count(jobs.length,'saved job'),
    'Revisit the requirements and check the original posting before applying.','nav','Review jobs',{view:'progress'});
  return item('Build your shortlist','Save a role to track its status and next step in Progress.',
    'radar-jobs',demo?'Sample jobs':'Explore jobs');
}

function deadlineItem(tasks,today){
  const totals=taskCounts(tasks.filter(t=>t&&validDueDate(t.due)),today);
  if(!totals.open)return item('Plan this week’s applications','Choose two roles and tailor one example to each.',
    'plan-week','Review plan');
  const title=totals.overdue?count(totals.overdue,'overdue task'):
    totals.today?count(totals.today,'task')+' due today':count(totals.open,'open task');
  const hint=totals.overdue&&totals.today?count(totals.today,'task')+' due today. Review your deadlines.':
    totals.overdue?'Reschedule anything you still intend to do.':
    totals.today?'Start with the most urgent item on your list.':'Check priorities and add a deadline where needed.';
  return item(title,hint,'nav','Open tasks',{view:'tasks'});
}

function eventItem(event,today){
  if(text(event?.id)&&text(event.title)&&event.date&&validDueDate(event.date)&&event.date>=today){
    const when=event.date===today?'Today':date.format(Date.parse(event.date));
    return item('On the calendar · '+when,short(event.title)+' · Confirm details with the organiser.',
      'event-dossier','View event',{id:event.id});
  }
  return item('Prepare an interview question','Pick a dated company update and ask how it changes the team’s work.',
    'atlas','Company Insights');
}

// Counts only for private tasks and applications. No notes or task titles.
export function extraBriefs(ctx,rows=[],observations=[],now=Date.now()){
  const today=localDay(new Date(now));
  return [...marketItems(ctx,rows,observations,now),applicationItem(ctx.leads||{},ctx.demo),
    deadlineItem(ctx.tasks||[],today),eventItem(ctx.event,today)];
}
