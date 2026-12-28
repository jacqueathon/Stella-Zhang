import {escapeHtml as esc} from './core.mjs';
import {isOverdue, localDay, taskCounts, selectTasks, taskPriorities, taskTitleLimit} from './tasks.mjs';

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
      <button type="button" data-action="nav" data-view="tasks">Open to-do list →</button>
    </div>
  </div>`;
}

export function taskStorageNote(persistent) {
  const status = persistent ? 'Tasks save on this device first. Signed-in accounts sync automatically unless paused. Check the footer for sync status.' :
    'Session only: browser storage is unavailable.';
  return `${status} Export progress to keep a copy of your tasks.`;
}

export function taskPage(tasks, filter, query, persistent = true, today = localDay()) {
  const counts = taskCounts(tasks, today), visible = selectTasks(tasks, filter, query, today);
  const percent = tasks.length ? Math.round(counts.completed / tasks.length * 100) : 0;
  const empty = query ? 'No tasks match your search.' : filter === 'completed' ? 'Your completed tasks will appear here.' : filter === 'overdue' ? 'No overdue tasks.' : filter === 'today' ? 'Nothing due today. You can still work ahead.' : tasks.length ? 'All caught up. Add your next step when you are ready.' : 'A clear list starts with one small step. Add your first task above.';
  return `<div class="task-summary"><div class="panel"><strong>${counts.open}</strong><span>Open tasks</span></div><div class="panel"><strong>${counts.today}</strong><span>Due today${counts.overdue ? ` · ${counts.overdue} overdue` : ''}</span></div><div class="panel"><strong>${counts.completed}</strong><span>Completed</span><progress max="100" value="${percent}" aria-label="${percent}% of tasks completed"></progress></div></div>
    <section class="panel task-board" aria-labelledby="taskListHeading">
      <form id="taskForm" class="task-form"><label class="task-title-input">What is your next step?<input name="title" required maxlength="${taskTitleLimit}" placeholder="e.g. Finish my project proposal" autocomplete="off"></label><label>Due date <span class="subtitle">(optional)</span><input name="due" type="date"></label><label>Priority<select name="priority">${taskPriorities.map(p => `<option ${p === 'Medium' ? 'selected' : ''}>${p}</option>`).join('')}</select></label><button class="btn" type="submit">Add task</button></form>
      <div class="task-toolbar"><h2 id="taskListHeading" class="visually-hidden">Your tasks</h2><div class="task-filters" role="group" aria-label="Filter tasks">${[['open','Open',counts.open],['today','Today',counts.today],['overdue','Overdue',counts.overdue],['all','All',tasks.length],['completed','Completed',counts.completed]].map(([key,label,count]) => `<button class="${key === filter ? 'active' : ''}" data-action="task-filter" data-filter="${key}" aria-pressed="${key === filter}">${label} <span>${count}</span></button>`).join('')}</div><label class="task-search"><span class="visually-hidden">Search tasks</span><input type="search" data-search="tasks" placeholder="Search tasks" value="${esc(query)}"></label></div>
      <p class="task-result-count subtitle" role="status">${visible.length} ${visible.length === 1 ? 'task' : 'tasks'} shown · Due dates first, then priority</p>
      ${visible.length ? taskRows(visible, {today}) : `<div class="task-empty"><h3>${query ? 'Try another search' : 'A little breathing room'}</h3><p>${empty}</p></div>`}
    </section><p class="task-storage-note subtitle">${taskStorageNote(persistent)}</p>`;
}

function taskDialogForm(task, formId, creating = false) {
  return `<form id="${formId}"${creating ? '' : ` data-id="${esc(task.id)}"`}>
    <div class="form-grid">
      <label class="full">${creating ? 'Task title' : 'Task'}<input name="title" required maxlength="${taskTitleLimit}" value="${esc(task.title)}"${creating ? ' autofocus' : ''}></label>
      <label>Due date (optional)<input name="due" type="date" value="${esc(task.due)}"></label>
      <label>Priority<select name="priority">${taskPriorities.map(p => `<option ${p === task.priority ? 'selected' : ''}>${p}</option>`).join('')}</select></label>
    </div>
    ${creating ? '<p class="facts" id="leadTaskError" role="alert"></p>' : ''}
    <div class="form-actions">
      <button type="button" class="btn quiet" data-action="close">Cancel</button>
      <button type="submit" class="btn">Save task</button>
    </div>
  </form>`;
}

export function taskEditForm(task) {
  return taskDialogForm(task, 'editTaskForm');
}

export function leadTaskForm(identity, title) {
  return `<p class="facts">${esc(identity)}</p>` + taskDialogForm({title, due:'', priority:'Medium'}, 'leadTaskForm', true);
}
