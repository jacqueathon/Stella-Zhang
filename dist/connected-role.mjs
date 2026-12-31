import {escapeHtml as esc, safeUrl} from './core.mjs';
import {selectTasks} from './tasks.mjs';

// A fresh feed object belongs to one sign-in. Retain only a bounded set of
// public descriptions already opened in this tab. Nothing goes into sync.
const briefs=new WeakMap();
export function rememberBrief(feed,job,at=Date.now()){
  const entries=briefs.get(feed)??new Map();
  entries.delete(job.url);
  entries.set(job.url,{at,job:{...job,excerpt:job.excerpt.slice(0,18000)}});
  if(entries.size>8)entries.delete(entries.keys().next().value);
  briefs.set(feed,entries);
}

// Keep the stored lead key intact. A same-title listing is never a replacement.
// Resolve against the current workspace on every open, including after restore.
export function connectedRole(id,{leads,tasks,record,jobs=[],feed,now=Date.now()}){
  if(!Object.hasOwn(leads,id) || leads[id].type!=='job')return null;
  const lead=leads[id], item=record(id);
  if(!item || item.type!=='job' || item.id!==id)return null;
  const {title,company}=item;
  let url=safeUrl(item.url);
  if(!url.startsWith('https:') || new URL(url).username || new URL(url).password)url='';
  let job=item;
  if(lead.posting){
    if(id!=='posting:'+lead.posting.url)return null;
    const fresh=jobs.filter(j=>{
      const age=now-Date.parse(j.checked);
      return url && j.url===url && j.title===title && j.company===company && age>=0 && age<86400000;
    });
    const cached=briefs.get(feed)?.get(url);
    const usable=cached && now>=cached.at && now-cached.at<86400000 &&
      cached.job.title===title && cached.job.company===company;
    job=fresh.length===1?fresh[0]:!fresh.length&&usable?cached.job:{title,company,url,savedOnly:true};
  }
  return {id,lead,job,url,
    get tasks(){return selectTasks(tasks.filter(t=>t.sourceLeadId===id),'all');},
    get related(){
      const related=[];
      for(const [key,other] of Object.entries(leads)){
        if(key===id || other.type!=='job')continue;
        const role=record(key);
        if(company && role?.company===company)related.push({id:key,title:role.title,status:other.application||'Interested'});
      }
      return related;
    }
  };
}

const dueDate=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric'});
function followUp(task,icon){
  const date=task.due?dueDate.format(new Date(task.due+'T12:00:00')):'';
  return `<div class="cr-entry">
    <label class="cr-check"><input type="checkbox" data-task-toggle="${esc(task.id)}" ${task.completed?'checked':''}
      aria-label="${task.completed?'Reopen':'Complete'} ${esc(task.title)}"></label>
    <button type="button" class="cr-task" data-action="edit-task" data-id="${esc(task.id)}"
    aria-label="Edit follow-up, ${esc(task.title)}${date?', '+date:''}">
    <span>${esc(task.title)}</span>
    ${date?`<time datetime="${esc(task.due)}">${date}</time>`:''}${icon('chevron')}</button></div>`;
}

const actions={
  Interested:['fit','Review job fit'], Applied:['schedule','Schedule follow-up'],
  Interviewing:['practice','Practice interview'], Offer:['offer','Review offer'],
  Rejected:['similar','Find similar roles'], Declined:['similar','Find similar roles'],
  Withdrawn:['similar','Find similar roles']
};

export function roleOverview({id,lead,job,url,tasks},icon){
  const open=tasks.filter(t=>!t.completed), done=tasks.filter(t=>t.completed);
  const company=esc(job.company),key=esc(id),status=lead.application||'Interested';
  const [pane,label]=actions[status]||actions.Interested;
  const add=`data-action="lead-to-task" data-id="${key}"`;
  const go=name=>`data-action="connected-role" data-id="${key}" data-pane="${name}"`;
  const tool=(name,glyph,text)=>`<button type="button" ${go(name)}>
    ${icon(glyph)}<span>${text}</span>${icon('arrow')}</button>`;
  const saved=new Date(lead.savedAt);
  return `<div class="cr-role" data-id="${key}">
    <div class="cr-meta"><span data-status="${esc(status)}">${esc(status)}</span>
      ${Number.isFinite(+saved)?`<time datetime="${saved.toISOString()}">Saved ${dueDate.format(saved)}</time>`:''}</div>
    <div class="cr-actions">
      <button type="button" class="cr-primary" ${pane==='schedule'?add:go(pane)}>${label} ${icon('arrow')}</button>
      ${url?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">Job posting ${icon('external')}</a>`:''}
    </div>
    <section class="cr-follow">
      <div class="cr-head"><h3>Follow-ups</h3>
        ${pane==='schedule'?'':`<button type="button" ${add}>${icon('plus')} Add follow-up</button>`}
      </div>
      ${tasks.length?`<div class="cr-meter"><progress value="${done.length}" max="${tasks.length}" aria-label="Completed follow-ups"></progress>
        <span>${done.length} of ${tasks.length} done</span></div>`:''}
      ${open.map(t=>followUp(t,icon)).join('')||`<p>${done.length?'All follow-ups complete.':'No follow-ups yet.'}</p>`}
      ${done.length?`<details><summary>${done.length} completed</summary>${done.map(t=>followUp(t,icon)).join('')}</details>`:''}
    </section>
    <section class="cr-note">
      <div class="cr-head"><h3>My note</h3><button type="button" data-action="lead-notes" data-id="${key}">${lead.notes?.trim()?'Edit note':'Add note'}</button></div>
      ${lead.notes?.trim()?`<p>${esc(lead.notes)}</p>`:''}
    </section>
    <section class="cr-tools"><h3>More for this role</h3>
      ${pane==='practice'?'':tool('practice','target','Practice interview')}
      ${pane==='fit'?'':tool('fit','jobs','Review job fit')}
      ${tool('people','people','People at '+company)}
      ${tool('company','book','Company research')}
    </section>
  </div>`;
}

export function offerReview(job){
  return `<section class="cr-company"><h3>${esc(job.title)} · ${esc(job.company)}</h3>
    <p>Check your written offer before you respond.</p><ul>
      <li>When is your reply due? Confirm the start date and location.</li>
      <li>How do the base pay, bonus, benefits and time off compare with what you expected?</li>
      <li>What would you like the hiring manager to clarify about the team and first 90 days?</li>
    </ul>
    <button data-action="coach-task" data-title="Review the written offer and confirm the response deadline">Plan a follow-up</button></section>`;
}

// Use only active saved roles. Sharing a title term never links or merges records.
export function similarRoles({id,job},leads,record,icon){
  const words=title=>new Set((title.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[])
    .filter(w=>!['and','the','for','of','in','senior','junior','sr','jr','remote','ii','iii'].includes(w)));
  const terms=words(job.title),matches=[];
  for(const [key,other] of Object.entries(leads)){
    if(key===id||other.type!=='job'||other.stage==='Completed'||actions[other.application]?.[0]==='similar')continue;
    const role=record(key);
    if(!role?.title)continue;
    const shared=[...words(role.title)].filter(t=>terms.has(t)).length;
    if(shared)matches.push({key,role,shared});
  }
  return `<section class="cr-company"><h3>Similar saved roles</h3>
    ${matches.length?`<p>Other active roles with words in common with ${esc(job.title)}.</p>
      ${matches.sort((a,b)=>b.shared-a.shared).slice(0,5).map(({key,role})=>`<button data-action="connected-role" data-id="${esc(key)}">
        ${esc(role.title)} · ${esc(role.company)} ${icon('arrow')}</button>`).join('')}`:
      `<p>No similar roles in your saved jobs yet. Try searching Jobs for “${esc(job.title)}”.</p>`}
    </section>`;
}

export function roleCompany({job,related},evidence,icon){
  return `<section class="cr-company"><p>${esc(job.title)}</p>
    ${related.length?`<h3>Other saved roles here</h3>${related.map(role=>`<button type="button" data-action="connected-role" data-id="${esc(role.id)}">
      ${esc(role.title)} · ${esc(role.status)} ${icon('arrow')}</button>`).join('')}`:''}
    ${evidence?`<details><summary>Archived company research</summary><p>These sources cover earlier postings at ${esc(job.company)}. They may describe different roles.</p>${evidence}</details>`:`<p>No saved research for this employer yet.</p>
      <h3>Questions to explore</h3><ul><li>Which team would I join as a ${esc(job.title)}?</li>
      <li>How would that team measure success in the first 90 days?</li></ul>`}
  </section>`;
}
