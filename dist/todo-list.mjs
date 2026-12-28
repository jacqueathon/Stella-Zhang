import {escapeHtml as esc} from './core.mjs';
import {isOverdue, localDay, selectTasks, taskCounts, taskPriorities, taskTitleLimit} from './tasks.mjs';

export function ensureTodoStyles(doc=globalThis.document){
  if(!doc?.head || doc.getElementById('todo-style'))return;
  const link=doc.createElement('link');
  link.id='todo-style';
  link.rel='stylesheet';
  link.href='/todo-list.css';
  doc.head.append(link);
  doc.addEventListener('click',event=>{
    const menu=doc.querySelector('#todo .td-menu[open]');
    if(!menu || event.target.closest('summary')===menu.querySelector('summary'))return;
    if(menu.contains(event.target))menu.querySelector('summary').focus({preventScroll:true});
    menu.open=false;
  },true);
  doc.addEventListener('keydown',event=>{
    if(event.key!=='Escape')return;
    const menu=doc.querySelector('#todo .td-menu[open]');
    if(!menu)return;
    menu.open=false;
    menu.querySelector('summary').focus();
  });
}

const icons={
  plus:'M12 5v14M5 12h14',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',
  arrow:'M6 18 18 6M7 6h11v11',
  flag:'M5 21V4c5-4 9 4 15 0v10c-6 4-10-4-15 0',
  pencil:'m15 5 4 4M4 20l4-1L21 6l-4-4L4 15z',
  remove:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  options:'M3 7h8m4 0h6M3 17h3m4 0h11M15 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM10 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  download:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  target:'M21 12a9 9 0 1 1-9-9M17 12a5 5 0 1 1-5-5m0 5 9-9m-4 0v4h4'
};
const glyph=key=>`<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18"><path d="${icons[key]}"/></svg>`;
const sourceLabel=item=>[item.name || item.title,item.type==='company'?'':item.company].filter(Boolean).join(' · ');

export function savedTaskSources(leadIds,lookup){
  const sources=new Map();
  for(const id of leadIds){
    const item=lookup(id);
    if(item)sources.set(id,sourceLabel(item));
  }
  return sources;
}

export function sourcePicker(sources,selected=''){
  return `<label class="full">Link to a saved item<select name="sourceLeadId"><option value="">No link</option>
    ${[...sources].map(([id,label])=>`<option value="${esc(id)}"${id===selected?' selected':''}>${esc(label)}</option>`).join('')}
  </select></label>`;
}

function taskRow(task,source,today){
  const {id,title,due,completed,priority,sourceLeadId}=task;
  const date=due && new Date(due+'T12:00:00').toLocaleDateString('en-US',
    {month:'short',day:'numeric',year:due.slice(0,4)===today.slice(0,4)?undefined:'numeric'});
  const late=isOverdue(task,today);
  return `<li class="td-row${completed?' td-done':''}">
    <label class="td-check"><input type="checkbox" data-task-toggle="${esc(id)}" ${completed?'checked':''}
      aria-label="Mark ${esc(title)} ${completed?'incomplete':'complete'}"></label>
    <div class="td-text">
      <button type="button" class="td-title task-title" data-action="edit-task" data-id="${esc(id)}" aria-label="Edit ${esc(title)}">${esc(title)}</button>
      ${source?`<button type="button" class="td-link" data-action="open-saved" data-id="${esc(sourceLeadId)}"
        aria-label="View saved item — ${esc(source)}">${esc(source)} ${glyph('arrow')}</button>`:''}
    </div>
    <div class="td-meta">
      <span class="td-priority${priority==='High'&&!completed?' td-high':''}" aria-label="${esc(priority)} priority">${priority==='High'&&!completed?glyph('flag'):''}${esc(priority)}</span>
      ${due?`<time datetime="${esc(due)}" class="${late?'td-late':''}">${late?'<span class="td-sr">Overdue · </span>':''}${esc(date)}</time>`:'<span>No date</span>'}
    </div>
    <details class="td-menu" name="task-menu">
      <summary aria-label="Actions for ${esc(title)}"><svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20"><path d="M5 12h.1M12 12h.1M19 12h.1" stroke-width="3.5"/></svg></summary>
      <div>
        <button type="button" data-action="edit-task" data-id="${esc(id)}">${glyph('pencil')}Edit task</button>
        <button type="button" data-action="delete-task" data-id="${esc(id)}" aria-label="Delete ${esc(title)}">${glyph('remove')}Delete</button>
      </div>
    </details>
  </li>`;
}

function quickAdd(sources,expanded){
  return `<form id="taskForm" class="td-add">
    <label class="td-input">${glyph('plus')}<input name="title" required maxlength="${taskTitleLimit}" autocomplete="off" placeholder="What needs doing?" aria-label="Task title"></label>
    <details class="td-details" ${expanded?'open':''}>
      <summary aria-label="Due date, priority and saved item">${glyph('options')}<span>Details</span></summary>
    </details>
    <button type="submit" class="td-primary">Add task</button>
    <div class="td-fields">
      <label>Due date<input type="date" name="due"></label>
      <label>Priority<select name="priority">${taskPriorities.map(p=>`<option${p==='Medium'?' selected':''}>${p}</option>`).join('')}</select></label>
      ${sourcePicker(sources)}
    </div>
  </form>`;
}

export function todoList(tasks,filter,query,persistent=true,today=localDay(),options={}){
  const {sources=new Map(),customer=false,expanded=false}=options;
  const counts=taskCounts(tasks,today);
  const search=query.trim().toLowerCase();
  const visible=selectTasks(tasks,filter,'',today).filter(task=>
    task.title.toLowerCase().includes(search) || sources.get(task.sourceLeadId)?.toLowerCase().includes(search));
  const groups=new Map();
  for(const task of visible){
    const name=task.completed?'Completed':!task.due?'No due date':isOverdue(task,today)?'Overdue':task.due===today?'Today':'Upcoming';
    if(!groups.has(name))groups.set(name,[]);
    groups.get(name).push(task);
  }
  const empty=search?'No tasks match your search.':filter==='completed'?'Your completed tasks will appear here.':
    filter==='overdue'?'No overdue tasks.':filter==='today'?'Nothing due today.':
    tasks.length?'All tasks complete.':'Add your first task above.';
  const tabs=[['open','Open',counts.open],['today','Today',counts.today],['overdue','Overdue',counts.overdue],
    ['completed','Completed',counts.completed],['all','All',tasks.length]];
  return `<section id="todo" aria-labelledby="todo-heading">
    <header class="td-head">
      <h1 id="todo-heading">To-do</h1>
      <div class="td-tools">
        ${customer?`<button type="button" data-action="coach" data-tool="plan">${glyph('target')}Plan my next steps</button>`:''}
        <button type="button" aria-label="Export progress" aria-haspopup="dialog" data-action="export">${glyph('download')}Export</button>
      </div>
    </header>
    <div id="task-storage-status" role="status" ${persistent?'hidden':'class="notice amber"'}>${persistent?'':'Session only. Export progress before closing this page.'}</div>
    <div class="td-toolbar">
      <div class="task-filters" role="group" aria-label="Filter tasks">
        ${tabs.map(([key,label,count])=>`<button type="button" class="${key===filter?'active':''}" data-action="task-filter" data-filter="${key}" aria-pressed="${key===filter}">${label} <span>${count}</span></button>`).join('')}
      </div>
      <label class="td-search">${glyph('search')}<input type="search" data-search="tasks" aria-label="Search tasks and saved items" placeholder="Search tasks" value="${esc(query)}"></label>
    </div>
    ${quickAdd(sources,expanded)}
    <span role="status" class="td-sr">${visible.length} ${visible.length===1?'task':'tasks'} shown</span>
    ${[...groups].map(([name,items])=>`<section class="td-group">
      <h2 class="${name==='Overdue'?'td-late':''}">${name}</h2>
      <ul>${items.map(task=>taskRow(task,sources.get(task.sourceLeadId),today)).join('')}</ul>
    </section>`).join('') || `<p class="td-empty">${empty}</p>`}
  </section>`;
}
