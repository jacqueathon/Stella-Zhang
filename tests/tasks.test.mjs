import test from 'node:test';
import assert from 'node:assert/strict';
import {initialState} from '../dist/core.mjs';
import {profiles} from '../dist/data.mjs';
import {normalizeTasks,saveTask,setTaskCompleted,deleteTask,selectTasks,taskCounts,localDay,validDueDate} from '../dist/tasks.mjs';
import {taskPage,taskRows,taskWidget,taskEditForm} from '../dist/tasks-view.mjs';

const add = (tasks, id, changes = {}) => saveTask(tasks, {title:id, due:'', priority:'Medium', ...changes}, id, '2026-11-11T18:00:00Z');

test('tasks survive JSON persistence without leaking into another profile', () => {
  const a = initialState(profiles[0]), b = initialState(profiles[1]);
  a.tasks = add(a.tasks, 'proposal', {due:'2026-11-15', priority:'High'});
  a.tasks = setTaskCompleted(a.tasks, 'proposal', true);
  assert.deepEqual(b.tasks, []);
  assert.deepEqual(normalizeTasks(JSON.parse(JSON.stringify(a)).tasks), a.tasks);
  assert.deepEqual(initialState(profiles[0]).tasks, []);
});

test('legacy and malformed stored tasks recover without creating unusable rows', () => {
  assert.deepEqual(normalizeTasks(undefined), []);
  assert.deepEqual(normalizeTasks({}), []);
  const tasks = normalizeTasks([null, {id:'empty',title:' '}, {id:'a',title:' A ',priority:'urgent',due:'2026-02-30',completed:'false'}, {id:'a',title:'duplicate'}]);
  assert.deepEqual(tasks, [{id:'a',title:'A',priority:'Medium',due:'',completed:false,createdAt:''}]);
});

test('add, edit, complete, reopen and delete preserve other tasks and completion on edit', () => {
  const original = add(add([], 'a'), 'b');
  const done = setTaskCompleted(original, 'a', true);
  const edited = saveTask(done, {title:' Revised ',due:'2026-12-01',priority:'High'}, 'a', 'later');
  assert.equal(edited[0].title, 'Revised');
  assert.equal(edited[0].completed, true);
  assert.equal(edited[0].createdAt, original[0].createdAt);
  assert.deepEqual(edited[1], original[1]);
  assert.equal(original[0].completed, false);
  assert.equal(setTaskCompleted(edited, 'a', false)[0].completed, false);
  assert.deepEqual(deleteTask(edited, 'a'), [original[1]]);
});

test('blank titles, oversized input, invalid priorities and impossible dates are rejected', () => {
  for (const changes of [{title:'   '},{title:'x'.repeat(161)},{priority:'Urgent'},{due:'2026-02-30'},{due:'not-a-date'}]) {
    assert.throws(() => add([], 'a', changes));
  }
  assert.equal(validDueDate('2028-02-29'), true);
  assert.equal(validDueDate('2026-02-29'), false);
  assert.equal(validDueDate(''), true);
});

test('due dates use the local calendar, including just before midnight', () => {
  assert.equal(localDay(new Date(2026, 10, 11, 23, 59)), '2026-11-11');
  assert.equal(localDay(new Date(2026, 10, 12, 0, 1)), '2026-11-12');
});

test('filters, search and counts distinguish overdue, today and completed', () => {
  let tasks = add(add(add([], 'Proposal', {due:'2026-11-10'}), 'Homework', {due:'2026-11-11'}), 'Interview', {due:'2026-11-11'});
  tasks = setTaskCompleted(tasks, 'Interview', true);
  assert.deepEqual(taskCounts(tasks, '2026-11-11'), {open:2,today:1,overdue:1,completed:1});
  assert.deepEqual(selectTasks(tasks, 'today', '', '2026-11-11').map(t=>t.id), ['Homework']);
  assert.deepEqual(selectTasks(tasks, 'completed').map(t=>t.id), ['Interview']);
  assert.deepEqual(selectTasks(tasks, 'all', ' PROPOSAL ').map(t=>t.id), ['Proposal']);
});

test('pending tasks sort by date then priority, with undated and completed tasks last', () => {
  let tasks = [];
  for (const [id, changes] of [['undated',{}],['low',{due:'2026-11-12',priority:'Low'}],['high',{due:'2026-11-12',priority:'High'}],['earlier',{due:'2026-11-10'}],['done',{due:'2026-11-01'}]]) tasks=add(tasks,id,changes);
  tasks = setTaskCompleted(tasks, 'done', true);
  assert.deepEqual(selectTasks(tasks, 'all').map(t=>t.id), ['earlier','high','low','undated','done']);
});

test('task text is escaped in rows, edit forms, search and dashboard previews', () => {
  const tasks = add([], 'unsafe', {title:'<img src=x onerror="alert(1)">'});
  for (const html of [taskRows(tasks),taskEditForm(tasks[0]),taskWidget(tasks),taskPage(tasks,'all','" autofocus><img>')]) {
    assert.doesNotMatch(html, /<img/);
    assert.match(html, /&lt;/);
  }
});

test('empty views, completed previews and unavailable-storage notices are explicit', () => {
  assert.match(taskPage([], 'open', ''), /first task/);
  assert.match(taskPage([], 'today', ''), /Nothing due today/);
  assert.match(taskPage([], 'completed', ''), /completed tasks will appear/);
  assert.match(taskPage([], 'open', '', false), /Session only/);
  assert.doesNotMatch(taskPage([], 'open', '', false), /Saved automatically/);
  assert.match(taskWidget(setTaskCompleted(add([], 'a'), 'a', true)), /All caught up/);
});

test('setting task completion repeats safely and an explicit opposite request still works', () => {
  const original = add(add([], 'a'), 'b');
  assert.equal(setTaskCompleted(original, 'missing', true), null);
  const completed = setTaskCompleted(original, 'a', true);
  assert.equal(setTaskCompleted(completed, 'a', true), completed);
  assert.deepEqual(completed, [{...original[0], completed:true}, original[1]]);
  assert.equal(completed[1], original[1]);
  const reopened = setTaskCompleted(completed, 'a', false);
  assert.deepEqual(reopened, original);
  assert.equal(setTaskCompleted(reopened, 'a', false), reopened);
  assert.equal(original[0].completed, false);
  assert.equal(completed[0].completed, true);
});

test('Overdue filters incomplete past tasks and composes with title search and profile state', () => {
  const today = '2026-11-11';
  const alex = initialState(profiles[0]), maya = initialState(profiles[1]);
  for (const [title, due] of [
    ['Past proposal', '2026-11-10'], ['Past interview', '2026-11-09'],
    ['Today proposal', today], ['Future proposal', '2026-11-12'],
    ['Undated proposal', ''], ['Done proposal', '2026-11-08'],
  ]) alex.tasks = add(alex.tasks, title, {due});
  alex.tasks = setTaskCompleted(alex.tasks, 'Done proposal', true);
  maya.tasks = add(maya.tasks, 'Maya proposal', {due:'2026-11-10'});

  const overdue = (tasks, query = '') => selectTasks(tasks, 'overdue', query, today).map(task => task.title);
  assert.deepEqual(overdue(alex.tasks), ['Past interview', 'Past proposal']);
  assert.equal(taskCounts(alex.tasks, today).overdue, 2);
  assert.deepEqual(overdue(alex.tasks, ' PROPOSAL '), ['Past proposal']);
  assert.deepEqual(overdue(maya.tasks), ['Maya proposal']);
  assert.deepEqual(overdue(setTaskCompleted(alex.tasks, 'Past proposal', true)), ['Past interview']);

  const html = taskPage(alex.tasks, 'overdue', ' PROPOSAL ', true, today);
  assert.match(html, /data-filter="overdue" aria-pressed="true">Overdue <span>2<\/span>/);
  assert.match(html, /Past proposal/);
  assert.match(html, /Overdue ·/);
  assert.doesNotMatch(html, /Past interview|Today proposal|Future proposal|Undated proposal|Done proposal/);
  assert.match(taskPage([], 'overdue', '', true, today), /No overdue tasks/);
  assert.match(taskPage(alex.tasks, 'overdue', 'other', true, today), /No tasks match your search/);
});

test('a due-today task becomes overdue immediately after local midnight', () => {
  const tasks = add([], 'Midnight task', {due:'2026-12-31'});
  const before = localDay(new Date(2026, 11, 31, 23, 59, 59));
  const after = localDay(new Date(2027, 0, 1, 0, 0, 0));
  assert.equal(selectTasks(tasks, 'overdue', '', before).length, 0);
  assert.equal(taskCounts(tasks, before).overdue, 0);
  assert.equal(selectTasks(tasks, 'overdue', '', after)[0].title, 'Midnight task');
  assert.equal(taskCounts(tasks, after).overdue, 1);
});
