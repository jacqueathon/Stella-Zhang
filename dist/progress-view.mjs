import {escapeHtml as esc, safeUrl} from './core.mjs';
import {compareTasks} from './tasks.mjs';
import {progressStages} from './progress.mjs';
import {applicationStages} from './workspace-backup.mjs';

export function ensureProgressStyles(doc=globalThis.document) {
  if(!doc?.head||doc.getElementById('progress-style'))return;
  const link=doc.createElement('link');
  link.id='progress-style';
  link.rel='stylesheet';
  link.href='/progress-view.css';
  doc.head.append(link);
}

const kinds={job:'Jobs',person:'People',company:'Companies',event:'Events'};
const referrals=['No referral discussed','Conversation planned','Advice received','Referral offered','Referral submitted'];
const options=(values,value)=>values.map(v=>`<option${v===value?' selected':''}>${esc(v)}</option>`).join('');
const date=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric'});
const glyphs={
  board:'M3 4h7v16H3zM14 4h7v16h-7z',
  list:'M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1',
  restore:'M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v6l4 2',
  filters:'M3 7h5m4 0h9M3 17h10m4 0h4M12 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0m5 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0'
};
const glyph=name=>`<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="${glyphs[name]}"/></svg>`;

export const initialFilters=()=>({kind:'',status:'',stage:'',layout:'board',showFilters:false});

export function filterBoard(groups,filters,selected='') {
  return new Map([...groups].filter(([stage])=>!filters.stage||stage===filters.stage)
    .map(([stage,items])=>[stage,items.filter(({item,lead})=>
      (!filters.kind||filters.kind===item.type) &&
      (!filters.status||(item.type==='job'&&(lead.application||'Interested')===filters.status)))
      .sort((a,b)=>Number(b.id===selected)-Number(a.id===selected) ||
        Date.parse(b.lead.savedAt)-Date.parse(a.lead.savedAt))]));
}

// A board move is always a separate choice. Never undo a student's manual move.
export function suggestedStage(lead) {
  if(lead.type!=='job'||lead.stage==='Completed')return '';
  if(['Rejected','Withdrawn','Declined'].includes(lead.application))return 'Completed';
  if(lead.stage==='Saved'){
    if(lead.application==='Applied')return 'Waiting';
    if(['Interviewing','Offer'].includes(lead.application))return 'In progress';
  }
  return '';
}

export function progressHeader(customer,icon,filters,query) {
  return `<header class="pg-top">
    <h1>My progress</h1>
    <div class="pg-tools">
      <button data-action="export" aria-haspopup="dialog" aria-label="Export progress">${icon('download')}Export</button>
      <button data-action="restore" aria-haspopup="dialog" aria-label="Restore backup">${glyph('restore')}Restore</button>
      ${customer?`<button class="pg-primary" data-action="coach" data-tool="plan">Plan my next steps</button>`:''}
    </div>
  </header>
  <div class="pg-controls">
    <div role="group" aria-label="Layout" class="pg-layout">
      ${['board','list'].map(layout=>`<button type="button" data-action="progress-layout" data-layout="${layout}" aria-pressed="${filters.layout===layout}">${glyph(layout)}${layout==='board'?'Board':'List'}</button>`).join('')}
    </div>
    <label class="pg-search">${icon('search')}<input id="progressSearch" type="search" value="${esc(query)}" aria-label="Search saved items" placeholder="Search saved items" aria-controls="progressBoard"></label>
    <button class="pg-filter-button" type="button" data-action="progress-filters" aria-controls="pgFilters" aria-expanded="${filters.showFilters}">
      ${glyph('filters')}<span>Filters</span>
    </button>
  </div>
  <div id="pgFilters"${filters.showFilters?'':' hidden'}>
    <label>Type<select aria-label="Item type" data-progress-filter="kind">
      <option value="">All types</option>${Object.entries(kinds).map(([k,label])=>`<option value="${k}"${filters.kind===k?' selected':''}>${label}</option>`).join('')}
    </select></label>
    ${customer?`<label>Job status<select aria-label="Filter by application status" data-progress-filter="status">
      <option value="">All statuses</option>${options(applicationStages,filters.status)}</select></label>`:''}
    <label>Board stage<select aria-label="Filter by board stage" data-progress-filter="stage">
      <option value="">All stages</option>${options(progressStages,filters.stage)}</select></label>
    ${customer?'<div id="progressStats"></div>':''}
  </div>
  <div class="pg-results"><span id="progressCount" role="status"></span>
    <button type="button" id="clearProgress" data-action="clear-progress">Clear filters</button>
  </div>
  <div id="progressBoard" role="region" aria-label="Saved items"></div>`;
}

// Older backups and standalone practice tasks do not have a saved item link.
export function followUpCounts(tasks) {
  const counts=new Map();
  for(const task of tasks){
    const {sourceLeadId,completed,title}=task;
    if(!sourceLeadId)continue;
    const count=counts.get(sourceLeadId) || {open:0,completed:0};
    count[completed?'completed':'open']++;
    if(!completed && title && (!count.next || compareTasks(task,count.next)<0))count.next=task;
    counts.set(sourceLeadId,count);
  }
  return counts;
}

function initials(label) {
  const letters=String(label||'').split(/\s+/).map(word=>word.match(/[\p{L}\p{N}]/u)?.[0]);
  return letters.filter(Boolean).slice(0,2).join('').toUpperCase();
}

function savedDate(lead) {
  const saved=new Date(lead.savedAt);
  return Number.isFinite(+saved)?`<time datetime="${saved.toISOString()}">Saved ${date.format(saved)}</time>`:'';
}

function noteSummary(lead,tasks) {
  return lead.notes?.trim()||tasks?`<div class="pg-notes">
      ${lead.notes?.trim()?`<p>${esc(lead.notes)}</p>`:''}
      ${tasks?`<p class="pg-followups">Follow-ups · ${tasks.open} open · ${tasks.completed} completed</p>`:''}
    </div>`:'';
}

export function progressHistory(lead,tasks) {
  return `${savedDate(lead)}${tasks?.next||tasks?.completed?noteSummary(lead,tasks):''}`;
}

export function progressNote(lead,tasks,role) {
  const next=role&&tasks?.next;
  return next?`<div class="pg-notes pg-next">
      <p>Next follow-up${next.due?` · <time datetime="${esc(next.due)}">${date.format(new Date(next.due+'T12:00:00'))}</time>`:''}</p>
      <strong>${esc(next.title)}</strong>
    </div>`:role&&tasks?.completed?'<div class="pg-notes pg-done">All follow-ups complete</div>':noteSummary(lead,tasks);
}

function renderCard(card,customer,icon,tasks) {
  const {id,item,lead,title,expanded,selected}=card;
  const name=esc(title), key=esc(id);
  const job=item.type==='job', person=item.type==='person';
  const organization=person?[item.title,item.company].filter(Boolean).join(' · '):item.company;
  const status=lead.application||'Interested';
  const move=customer?suggestedStage(lead):'';
  const role=customer&&job;
  const letters=(job&&initials(organization))||initials(title);
  const subtitle=job?organization:person?organization||'Contact':item.type==='company'?'Company':organization||'Event';
  return `<article class="pg-item${selected?' pg-selected':''}" data-saved-id="${key}">
    <div class="pg-title">
      ${letters?`<span class="pg-initials" aria-hidden="true">${esc(letters)}</span>`:''}
      <div>
        <h3 tabindex="-1">${name}</h3>
        <p>${esc(subtitle)}</p>
      </div>
    </div>
    <button type="button" data-action="progress-manage" data-id="${key}" aria-label="Manage ${name}${job&&organization?' at '+esc(organization):''}" aria-expanded="${expanded}">
      <svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">${[5,12,19].map(x=>`<circle cx="${x}" cy="12" r="1.6"/>`).join('')}</svg>
    </button>
    ${progressNote(lead,tasks,role)}
    <div class="pg-row">
      ${customer&&job?`<label class="pg-status" data-status="${esc(status)}">
        <select data-application="${key}" aria-label="Application status for ${name}">${options(applicationStages,status)}</select>${icon('chevron')}</label>`:''}
      ${role?`<button type="button" class="cr-open" data-action="connected-role" data-id="${key}" aria-haspopup="dialog" aria-label="Open role, ${name} at ${esc(organization)}">Open role ${icon('arrow')}</button>`:savedDate(lead)}
    </div>
    ${move?`<button class="pg-move" data-action="move-progress" data-id="${key}" data-destination="${move}">Move to ${move} ${icon('arrow')}</button>`:''}
    ${expanded?progressEditor(card,customer,icon,tasks):''}
  </article>`;
}

export function progressEditor({id,item,lead,title,detailId},customer,icon,tasks) {
  const name=esc(title), key=esc(id);
  const person=item.type==='person';
  const link=lead.posting?safeUrl(item.url):'';
  const role=customer&&item.type==='job';
  return `<div class="pg-editor">
      ${role?`<div class="pg-history">${progressHistory(lead,tasks)}</div>`:''}
      <label>Board stage<select data-stage="${key}" aria-label="Board stage for ${name}">${options(progressStages,lead.stage)}</select></label>
      ${person?`<label>Referral status<select data-referral="${key}" aria-label="Referral status for ${name}">${options(referrals,lead.referral)}</select></label>`:''}
      <div class="pg-links">
        ${lead.posting?(link.startsWith('https:')?`<a href="${esc(link)}" target="_blank" rel="noopener noreferrer">Job posting ${icon('external')}</a>`:'')
          :`<button data-action="${esc(item.type)}" data-id="${esc(detailId)}">View details ${icon('arrow')}</button>`}
        ${customer&&lead.posting?`<button data-action="report-status" data-id="${esc(item.url)}">View job report</button>`:''}
        <button data-action="lead-notes" data-id="${key}">${lead.notes?'Edit note':'Add note'}</button>
        <button data-action="lead-to-task" data-id="${key}" aria-label="Add to To-do — ${name}">Add to To-do</button>
        <button data-action="remove-lead" data-id="${key}" aria-label="Remove from progress — ${name}">Remove from progress</button>
      </div>
    </div>`;
}

const batchSize=6;
function columnCards(stage,items,render,pages,keep) {
  if(!items.length)return '<div class="pg-none">No items</div>';
  if(!pages||items.length<=batchSize)return items.map(render).join('');
  const end=Math.max(batchSize,keep?items.findLastIndex(entry=>keep(entry.id))+1:0);
  if(end===items.length)return items.map(render).join('');
  const remaining=items.slice(end);
  pages.set(stage,{remaining,render});
  return items.slice(0,end).map(render).join('')+
    `<button type="button" class="pg-more" data-more-stage="${esc(stage)}">Show ${remaining.length} more</button>`;
}

// Append near the bottom of a stage. Never move a focused control or push down
// a later stage when someone follows a direct link to it.
export function watchColumns(board,pages) {
  if(!pages.size)return;
  const observer=new IntersectionObserver(entries=>{
    for(const {target,isIntersecting,boundingClientRect} of entries){
      if(!target.isConnected){observer.unobserve(target);continue;}
      if(isIntersecting && boundingClientRect.top>=window.innerHeight/2 && target!==document.activeElement)append(target,false);
    }
  },{rootMargin:'0px 0px 360px'});
  function append(button,all){
    const page=pages.get(button.dataset.moreStage);
    if(!page)return;
    const {remaining,render}=page;
    const previous=button.previousElementSibling;
    const next=remaining.splice(0,all?remaining.length:batchSize);
    button.insertAdjacentHTML('beforebegin',next.map(render).join(''));
    if(remaining.length)button.textContent=`Show ${remaining.length} more`;
    else{
      observer.unobserve(button);
      pages.delete(button.dataset.moreStage);
      button.remove();
    }
    if(all)previous.nextElementSibling.querySelector('h3').focus();
  }
  for(const button of board.querySelectorAll('[data-more-stage]')){
    button.addEventListener('click',()=>append(button,true));
    observer.observe(button);
  }
  return ()=>observer.disconnect();
}

export function boardContent(groups,{customer,icon,progressCard,filtering,tasks=[],pages,keep}) {
  const followUps=followUpCounts(tasks);
  const count=[...groups.values()].reduce((n,items)=>n+items.length,0);
  if(!count)return `<section class="pg-empty">
    <h2>${filtering?'No matching items':'No saved items yet'}</h2>
    ${filtering?'<p>Try a different search or clear your filters.</p>':
      `<p>Save a job, person, company or event to track it here.</p>
      <button class="pg-primary" data-action="progress-browse">${customer?'Browse jobs':'Explore roles'} ${icon('arrow')}</button>`}
  </section>`;
  return [...groups].map(([stage,items])=>`<section class="pg-column" data-board-stage="${esc(stage)}" data-empty="${!items.length}">
    <h2 data-progress-stage="${stage}" tabindex="-1">${stage} <span>${items.length}</span></h2>
    ${columnCards(stage,items,entry=>renderCard(progressCard(entry),customer,icon,followUps.get(entry.id)),pages,keep)}
  </section>`).join('');
}
