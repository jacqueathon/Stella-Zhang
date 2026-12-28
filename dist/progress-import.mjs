import {readProgress} from './workspace-backup.mjs';
import {validDueDate} from './tasks.mjs';

const clean = text => text.trim().replace(/\s+/g,' ').normalize('NFC');
const identity = (...fields) => JSON.stringify(fields.map(field=>clean(field || '').toLowerCase()));
const taskKey = t => identity(t.title,t.due);
const meetingKey = m => identity(m.person,m.topic,m.date);
const leadKey = r => identity(r.type,r.name || r.title,r.name && (r.role || r.title),r.company);
const valid = (text,limit) => !!text?.trim() && text.length<=limit;
const sameProfile = (state,preview) => {
  if(state.profile.id!==preview.profileId || identity(state.profile.name)!==identity(preview.name)){
    throw Error('This report is for a different profile. Check the profile name or switch profiles.');
  }
};

// A report has no record IDs, private fields or live job URLs. Only reconnect
// a lead when the visible fields identify a single record in this workspace.
export function reportImport(report,state,records){
  const preview={profileId:state.profile.id,name:report.name,leads:{},tasks:[],meetings:[],
    duplicates:0,skipped:report.skipped || 0};
  sameProfile(state,preview);
  const catalog=new Map();
  for(const item of records){
    const key=leadKey(item);
    catalog.set(key,catalog.has(key) && catalog.get(key)!==item.id ? null : item.id);
  }
  const tasks=new Set(state.tasks.map(taskKey)), plans=new Set(state.meetings.map(meetingKey));
  const now=new Date().toISOString();
  // Validate each candidate against the same allowlists as JSON. A bad row
  // should not discard the other recoverable entries in a report.
  const check = partial => readProgress({leads:{},tasks:[],meetings:[],drafts:{},...partial});
  for(const row of report.saved){
    const {type,name,date,stage,application,referral,next}=row;
    const id=type==='company' && valid(name,200) ? 'company:'+name : catalog.get(leadKey(row));
    if(!id || !date || !validDueDate(date) || next?.length>2000 || referral?.length>120){
      preview.skipped++; continue;
    }
    const lead={type,stage,savedAt:new Date(date+'T12:00:00').toISOString(),
      ...(application && {application}),...(referral && {referral}),...(next && {notes:next})};
    try {
      const checked=check({leads:{[id]:lead}});
      if(Object.hasOwn(state.leads,id) || Object.hasOwn(preview.leads,id))preview.duplicates++;
      else preview.leads[id]=checked.leads[id];
    } catch { preview.skipped++; }
  }
  for(const {title,status,priority,due} of report.tasks){
    if(!['Open','Completed'].includes(status)){preview.skipped++;continue;}
    try {
      const [task]=check({tasks:[{id:crypto.randomUUID(),title,due,priority,completed:status==='Completed',createdAt:now}]}).tasks;
      const key=taskKey(task);
      if(tasks.has(key))preview.duplicates++;
      else { tasks.add(key); preview.tasks.push(task); }
    } catch { preview.skipped++; }
  }
  for(const {person,topic,date,status} of report.plans){
    if(!valid(person,120) || !valid(topic,1000)){preview.skipped++;continue;}
    try {
      const [plan]=check({meetings:[{id:'meeting-'+crypto.randomUUID(),person,topic,date,status}]}).meetings;
      const key=meetingKey(plan);
      if(plans.has(key))preview.duplicates++;
      else { plans.add(key); preview.meetings.push(plan); }
    } catch { preview.skipped++; }
  }
  return preview;
}

// Called inside the durable write, against the latest state, not the snapshot
// used by the preview. Never resurrect a row excluded at review time.
export function applyImport(next,preview,selected){
  sameProfile(next,preview);
  let added=0;
  if(selected.includes('leads')){
    for(const [id,lead] of Object.entries(preview.leads)){
      if(Object.hasOwn(next.leads,id))continue;
      next.leads[id]=lead;
      added++;
    }
  }
  for(const [field,key] of [['tasks',taskKey],['meetings',meetingKey]]){
    if(!selected.includes(field))continue;
    const existing=new Set(next[field].map(key));
    for(const item of preview[field]){
      if(existing.has(key(item)))continue;
      next[field].push(item);
      added++;
    }
  }
  return added;
}
