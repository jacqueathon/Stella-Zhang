import {escapeHtml as esc} from './core.mjs';
import {isOverdue, localDay, taskCounts, selectTasks, taskPriorities, taskTitleLimit} from './tasks.mjs';
import {sourcePicker} from './todo-list.mjs';

const formatDate = value => new Date(`${value}T12:00:00`).toLocaleDateString(undefined, {month:'short', day:'numeric', year:'numeric'});

export function taskRows(tasks, {compact = false, today = localDay()} = {}) {
  return `<ul class="task-list">${tasks.map(task => {
    const overdue = isOverdue(task, today);
    const due = task.due === today ? 'Today' : task.due ? formatDate(task.due) : 'No due date';
    return `<li class="task-row ${task.completed ? 'is-complete' : ''}">
      <label class="task-check"><input type="checkbox" data-task-toggle="${esc(task.id)}" ${task.completed ? 'checked' : ''} aria-label="${esc(`Mark ${task.title} ${task.completed ? 'incomplete' : 'complete'}`)}"></label>
      <div class="task-copy"><span class="task-title">${esc(task.title)}</span><div class="task-meta"><span class="task-priority priority-${task.priority.toLowerCase()}">${esc(task.priority)} priority</span><span class="${overdue ? 'task-overdue' : ''}">${overdue ? 'Overdue · ' : ''}${esc(due)}</span></div></div>
      ${compact ? '' : `<div class="task-actions"><button class="btn quiet small" data-action="edit-task" data-id="${esc(task.id)}" aria-label="${esc(`Edit ${task.title}`)}">Edit</button><button class="btn outline small" data-action="delete-task" data-id="${esc(task.id)}" aria-label="${esc(`Delete ${task.title}`)}">Delete</button></div>`}
    </li>`;
  }).join('')}</ul>`;
}

let currentLeads=()=>null;
export function configureTaskWidget(resolveLeads) {
  currentLeads=resolveLeads;
}

export function taskWidget(tasks,leads=currentLeads()) {
  const today = localDay();
  const open = selectTasks(tasks, 'open', '', today);
  const task = open[0];
  if (!task) return `<div class="task-widget" hidden>${tasks.length ? 'All caught up.' : ''}</div>`;
  const due = !task.due ? '' : task.due === today ? 'Due today'
    : `${isOverdue(task, today) ? 'Overdue' : 'Due'} · ${formatDate(task.due)}`;
  return `<div class="task-widget">
    <p class="fy-label">Up next${due ? ' &nbsp; / &nbsp; '+esc(due) : ''}</p>
    <h2>${esc(task.title)}</h2>
    <p class="fy-description">${esc(task.priority)} priority · ${open.length} open task${open.length===1?'':'s'}</p>
    <div class="fy-actions">
      <label class="fy-button">
        <input type="checkbox" data-task-toggle="${esc(task.id)}" aria-label="Mark complete — ${esc(task.title)}">
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></svg>
        Mark complete
      </label>
      ${leads&&task.sourceLeadId&&Object.hasOwn(leads,task.sourceLeadId)&&leads[task.sourceLeadId].type==='job'
        ?`<button type="button" data-action="open-saved" data-id="${esc(task.sourceLeadId)}">View saved job</button>`:''}
      <button type="button" data-action="nav" data-view="tasks">Open to-do list →</button>
    </div>
  </div>`;
}

export function taskStorageNote(persistent) {
  const status = persistent ? 'Tasks save on this device first. Signed-in accounts sync automatically unless paused. Check the footer for sync status.' :
    'Session only: browser storage is unavailable.';
  return `${status} Export progress to keep a copy of your tasks.`;
}

export {todoList as taskPage} from './todo-list.mjs';

function taskDialogForm(task, formId, creating = false, sources) {
  const source = creating && task.sourceLeadId ? ` data-source-lead-id="${esc(task.sourceLeadId)}"` : '';
  return `<form id="${formId}"${creating ? '' : ` data-id="${esc(task.id)}"`}${source}>
    <div class="form-grid">
      <label class="full">${creating ? 'Task title' : 'Task'}<input name="title" required maxlength="${taskTitleLimit}" value="${esc(task.title)}"${creating ? ' autofocus' : ''}></label>
      <label>Due date (optional)<input name="due" type="date" value="${esc(task.due)}"></label>
      <label>Priority<select name="priority">${taskPriorities.map(p => `<option ${p === task.priority ? 'selected' : ''}>${p}</option>`).join('')}</select></label>
      ${sources?.size ? sourcePicker(sources,task.sourceLeadId) : ''}
    </div>
    ${creating ? '<p class="facts" id="leadTaskError" role="alert"></p>' : ''}
    <div class="form-actions">
      <button type="button" class="btn quiet" data-action="close">Cancel</button>
      <button type="submit" class="btn">Save task</button>
    </div>
  </form>`;
}

export function taskEditForm(task,sources) {
  return taskDialogForm(task, 'editTaskForm',false,sources);
}

export function leadTaskForm(identity, title, sourceLeadId) {
  return `<p class="facts">${esc(identity)}</p>` + taskDialogForm({title, due:'', priority:'Medium',sourceLeadId}, 'leadTaskForm', true);
}
