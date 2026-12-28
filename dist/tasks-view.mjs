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

export function taskWidget(tasks) {
  const today = localDay();
  const counts = taskCounts(tasks, today), next = selectTasks(tasks, 'open', '', today).slice(0, 3);
  return `<section class="panel task-widget" aria-labelledby="taskWidgetHeading"><div class="section-heading"><div><p class="eyebrow">FOLLOW-UPS</p><h2 id="taskWidgetHeading">Next on your list</h2><p class="subtitle">${counts.open ? `${counts.open} open · ${counts.today} due today${counts.overdue ? ` · ${counts.overdue} overdue` : ''}` : 'No open tasks.'}</p></div><button class="text-button" data-action="nav" data-view="tasks">Open to-do list →</button></div>${next.length ? taskRows(next, {compact:true, today}) : `<p class="subtitle">${tasks.length ? 'All caught up. Your completed tasks are saved in your list.' : 'Add a deadline or a reminder to follow up on a saved role.'}</p>`}</section>`;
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
