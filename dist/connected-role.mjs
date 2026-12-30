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
  const related=[];
  for(const [key,other] of Object.entries(leads)){
    if(key===id || other.type!=='job')continue;
    const role=record(key);
    if(company && role?.company===company)related.push({id:key,title:role.title,status:other.application||'Interested'});
  }
  return {id,lead,job,url,related,tasks:selectTasks(tasks.filter(t=>t.sourceLeadId===id),'all')};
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

export function roleOverview({id,lead,job,url,tasks},icon){
  const open=tasks.filter(t=>!t.completed), done=tasks.filter(t=>t.completed);
  const company=esc(job.company),key=esc(id);
  const tool=(pane,glyph,label)=>`<button type="button" data-action="connected-role" data-pane="${pane}" data-id="${key}">
    ${icon(glyph)}<span>${label}</span>${icon('arrow')}</button>`;
  return `<div class="cr-role" data-id="${key}">
    <div class="cr-meta"><strong>${company}</strong><span data-status="${esc(lead.application||'Interested')}">${esc(lead.application||'Interested')}</span>
      ${url?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">Job posting ${icon('external')}</a>`:''}</div>
    ${lead.notes?.trim()?`<section class="cr-note"><h3>My note</h3><p>${esc(lead.notes)}</p></section>`:''}
    <section class="cr-follow">
      <div class="cr-head"><h3>Follow-ups</h3>
        <button type="button" data-action="lead-to-task" data-id="${key}">${icon('plus')} Add follow-up</button>
      </div>
      ${open.map(t=>followUp(t,icon)).join('')||`<p>${done.length?'All follow-ups complete.':'No follow-ups yet.'}</p>`}
      ${done.length?`<details><summary>${done.length} completed</summary>${done.map(t=>followUp(t,icon)).join('')}</details>`:''}
    </section>
    <section class="cr-tools"><h3>Prepare for this role</h3>
      ${tool('practice','target','Practice interview')}
      ${tool('people','people','People at '+company)}
      ${tool('company','book','Company research')}
    </section>
  </div>`;
}

export function roleCompany({job,related},evidence,icon){
  return `<section class="cr-company"><p>${esc(job.title)}</p>
    ${related.length?`<h3>Other saved roles here</h3>${related.map(role=>`<button type="button" data-action="connected-role" data-id="${esc(role.id)}">
      ${esc(role.title)} · ${esc(role.status)} ${icon('arrow')}</button>`).join('')}`:''}
    ${evidence?`<h3>Archived company research</h3>${evidence}`:`<p>No saved research for this employer yet.</p>
      <h3>Questions to explore</h3><ul><li>Which team would I join as a ${esc(job.title)}?</li>
      <li>How would that team measure success in the first 90 days?</li></ul>`}
  </section>`;
}
