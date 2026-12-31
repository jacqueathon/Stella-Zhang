import {projectByRole} from './planner-projects.mjs';

export const taskPriorities = ['High', 'Medium', 'Low'];
export const taskTitleLimit = 160;

// Saved postings can use a URL as part of their key. Only ever look the key
// up in this profile's leads, never use it as a navigation URL.
const validSource = key => typeof key === 'string' && key.trim() &&
  !Object.hasOwn(Object.prototype,key) && key !== 'prototype';

function shortenTitle(text, limit) {
  if (text.length <= limit) return text;
  return text.slice(0, limit - 1).replace(/[\uD800-\uDBFF]$/, '').trimEnd() + '…';
}

export function leadTaskTitle(identity, note) {
  const lead = identity.trim().replace(/\s+/g, ' ');
  const nextStep = typeof note === 'string' ? note.trim().replace(/\s+/g, ' ') : '';
  if (!nextStep) return shortenTitle(`Follow up on ${lead}`, taskTitleLimit);
  // Give both the lead identity and the saved next step space in the title.
  return shortenTitle(`${shortenTitle(lead, 72)} — ${nextStep}`, taskTitleLimit);
}


// A linked row already displays the full role and company below the action.
export function followUpTitle(item,note) {
  const action = typeof note === 'string' ? note.trim().replace(/\s+/g, ' ') : '';
  if (action) return shortenTitle(action, taskTitleLimit);
  const contact = item.type === 'job' ? item.company : item.type === 'person' ? item.name : '';
  return contact ? shortenTitle(`Follow up with ${contact}`, taskTitleLimit) : leadTaskTitle(item.name || item.title);
}

// Calendar dates are local, so a task does not become overdue at UTC midnight.
export function localDay(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function validDueDate(value) {
  if (!value) return true;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00`);
  return Number.isFinite(date.getTime()) && localDay(date) === value;
}

// Old workspaces have no tasks. Ignore malformed entries without touching leads.
export function normalizeTasks(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  return value.filter(task => {
    if (!task || typeof task.id !== 'string' || !task.id || seen.has(task.id) ||
        typeof task.title !== 'string' || !task.title.trim()) return false;
    seen.add(task.id);
    return true;
  }).map(task => ({
    id: task.id,
    title: task.title.trim().slice(0, taskTitleLimit),
    due: typeof task.due === 'string' && validDueDate(task.due) ? task.due : '',
    priority: taskPriorities.includes(task.priority) ? task.priority : 'Medium',
    ...(validSource(task.sourceLeadId) ? {sourceLeadId:task.sourceLeadId} : {}),
    completed: task.completed === true,
    createdAt: typeof task.createdAt === 'string' ? task.createdAt : '',
    ...(projectByRole.has(task.practiceRole) ? {practiceRole: task.practiceRole} : {}),
  }));
}

export function saveTask(tasks, values, id, now = new Date().toISOString()) {
  const saved = saveTaskFields(tasks, values, id, now);
  // An omitted field keeps the link. A deliberate "No link" submits an empty string.
  const source = values.sourceLeadId ?? tasks.find(task => task.id === id)?.sourceLeadId;
  if (validSource(source)) saved.find(task => task.id === id).sourceLeadId = source;
  return saved;
}

function saveTaskFields(tasks, values, id, now) {
  const title = String(values.title ?? '').trim();
  const due = values.due || '';
  if (!title || title.length > taskTitleLimit) throw new Error('Enter a task between 1 and 160 characters.');
  if (!validDueDate(due)) throw new Error('Choose a valid due date or leave it empty.');
  if (!taskPriorities.includes(values.priority)) throw new Error('Choose High, Medium or Low priority.');
  const old = tasks.find(task => task.id === id);
  const task = {id, title, due, priority: values.priority, completed: old?.completed ?? false, createdAt: old?.createdAt ?? now};
  const role = old?.practiceRole ?? values.practiceRole;
  if (projectByRole.has(role)) task.practiceRole = role;
  return old ? tasks.map(item => item.id === id ? task : item) : [...tasks, task];
}

export function setTaskCompleted(tasks, id, completed) {
  const index = tasks.findIndex(task => task.id === id);
  if (index === -1) return null;
  const task = tasks[index];
  if (task.completed === completed) return tasks;
  return tasks.map((item, position) => position === index ? {...task, completed} : item);
}
export const deleteTask = (tasks, id) => tasks.filter(task => task.id !== id);
export const isOverdue = (task, today) => !task.completed && Boolean(task.due) && task.due < today;

export const taskCounts = (tasks, today = localDay()) => ({
  open: tasks.filter(task => !task.completed).length,
  today: tasks.filter(task => !task.completed && task.due === today).length,
  overdue: tasks.filter(task => isOverdue(task, today)).length,
  completed: tasks.filter(task => task.completed).length,
});

export function compareTasks(a,b) {
  return Number(a.completed) - Number(b.completed) ||
    (a.due || '9999-12-31').localeCompare(b.due || '9999-12-31') ||
    taskPriorities.indexOf(a.priority) - taskPriorities.indexOf(b.priority) ||
    a.createdAt.localeCompare(b.createdAt);
}

export function selectTasks(tasks, filter = 'open', query = '', today = localDay()) {
  const search = query.trim().toLowerCase();
  return tasks.filter(task => {
    const matches = filter === 'all' || (filter === 'completed' ? task.completed :
      filter === 'today' ? !task.completed && task.due === today :
      filter === 'overdue' ? isOverdue(task, today) : !task.completed);
    return matches && task.title.toLowerCase().includes(search);
  }).sort(compareTasks);
}
