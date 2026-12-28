import test from 'node:test';
import assert from 'node:assert/strict';
import {initialState} from '../dist/core.mjs';
import {profiles} from '../dist/data.mjs';
import {saveTask,setTaskCompleted,normalizeTasks,followUpTitle} from '../dist/tasks.mjs';
import {taskPage,leadTaskForm,taskEditForm} from '../dist/tasks-view.mjs';
import {savedTaskSources} from '../dist/todo-list.mjs';
import {reconcile} from '../dist/progress-sync.mjs';
import {readProgress,exportWorkspace,readWorkspaceBackup} from '../dist/workspace-backup.mjs';

const today='2026-03-18';
const sourceLeadId='posting:https://example.org/a?team=1&role=2';
const title='Follow up with Alex';
const input={title,priority:'High',due:today,sourceLeadId};
const job={title:'Analyst',company:'Pine & Co',url:sourceLeadId.slice(8)};
const lookup=id=>id===sourceLeadId?job:null;
const sources=savedTaskSources([sourceLeadId],lookup);

test('the suggested action leaves the full role title to the saved-item link',()=>{
  const item={...job,type:'job'};
  assert.equal(followUpTitle(item,' Ask about\n  interviews '),'Ask about interviews');
  assert.equal(followUpTitle(item,''),'Follow up with Pine & Co');
  assert.equal(followUpTitle({name:'Alex',type:'person'},''),'Follow up with Alex');
  assert.equal(followUpTitle({type:'event',title:'Spring meeting'},''),'Follow up on Spring meeting');
  assert.ok(followUpTitle(item,'x'.repeat(200)).length<=160);
});

test('a scheduled follow-up keeps its original lead through edits, completion, sync and JSON restore',()=>{
  const [profile]=profiles,base=initialState(profile);
  base.leads[sourceLeadId]={type:'job',stage:'Saved',posting:job,savedAt:'2026-03-15T10:00:00.000Z',notes:'Ask about the interview'};
  const tasks=saveTask([],input,'t1');
  assert.equal(tasks[0].sourceLeadId,sourceLeadId);
  const changed=saveTask(tasks,{title:'Email Alex',due:'',priority:'Low'},'t1');
  const done=setTaskCompleted(changed,'t1',true);
  const synced=reconcile(readProgress(base),readProgress({...base,tasks:done}),readProgress(base));
  const {state}=readWorkspaceBackup(exportWorkspace({...base,...synced}),profile);
  assert.equal(state.tasks[0].sourceLeadId,sourceLeadId);
  assert.equal(state.tasks[0].completed,true);
  assert.equal(state.leads[sourceLeadId].notes,'Ask about the interview');
  assert.equal(state.leads[sourceLeadId].stage,'Saved');
  assert.equal(setTaskCompleted(state.tasks,'t1',false)[0].sourceLeadId,sourceLeadId);
});

test('only explicitly linked tasks get an exact, escaped saved-item link',()=>{
  const tasks=saveTask(saveTask([],input,'t1'),{title,priority:'High',due:today},'t2');
  const form=leadTaskForm('Analyst',title,sourceLeadId);
  assert.match(form,/data-source-lead-id="posting:https:\/\/example.org\/a\?team=1&amp;role=2"/);
  assert.doesNotMatch(leadTaskForm('Suggested',title),/data-source-lead-id/);
  const html=taskPage(tasks,'open','',true,today,{sources});
  assert.equal(html.match(/data-action="open-saved"/g)?.length,1);
  assert.match(html,/data-id="posting:https:\/\/example.org\/a\?team=1&amp;role=2"/);
  assert.match(html,/Pine &amp; Co/);
  const missing=taskPage(tasks,'open','',true,today);
  assert.doesNotMatch(missing,/data-action="open-saved"/);
  assert.match(missing,/Follow up with Alex/);
  for(const bad of [null,{},'','__proto__','constructor','prototype']){
    assert.equal(normalizeTasks([{...tasks[0],sourceLeadId:bad}])[0].sourceLeadId,undefined);
  }
});

test('To-do groups open tasks by date and can find the company even after a title edit',()=>{
  let tasks=saveTask([],input,'t1');
  tasks=saveTask(tasks,{title:'Check offer',priority:'Low',due:'2026-03-15'},'t2');
  tasks=saveTask(tasks,{title:'Practice',priority:'Medium',due:'2026-03-20'},'t3');
  const board=taskPage(tasks,'open','',true,today,{sources});
  assert.match(board,/<h[23][^>]*>Overdue[\s\S]*Check offer[\s\S]*<h[23][^>]*>Today[\s\S]*Follow up with Alex[\s\S]*Upcoming[\s\S]*Practice/);
  const search=taskPage(tasks,'open','pine',true,today,{sources});
  assert.match(search,/Follow up with Alex/);
  assert.doesNotMatch(search,/Check offer|Practice/);
});

test('an existing task can be linked, reassigned or unlinked without changing its other fields',()=>{
  const before=saveTask([],{title,priority:'Low'},'old');
  const linked=saveTask(before,{...before[0],sourceLeadId},'old');
  const choices=new Map([[sourceLeadId,'Analyst · Pine & Co'],['other','Analyst · Cedar']]);
  const html=taskEditForm(linked[0],choices);
  assert.match(html,/name="sourceLeadId"/);
  assert.match(html,/selected>Analyst · Pine &amp; Co/);
  assert.match(html,/value="other">Analyst · Cedar/);
  const changed=saveTask(linked,{...linked[0],sourceLeadId:'other'},'old');
  assert.equal(changed[0].sourceLeadId,'other');
  const unlinked=saveTask(changed,{...changed[0],sourceLeadId:''},'old');
  assert.deepEqual(before,unlinked);
  assert.equal(linked[0].sourceLeadId,sourceLeadId);
});

test('To-do uses the shared export picker and keeps planning available to signed-in users',()=>{
  const page=taskPage([],'open','',true,today,{customer:true});
  assert.equal(page.match(/data-action="export"/g)?.length,1);
  assert.match(page,/aria-label="Export progress" aria-haspopup="dialog"/);
  assert.doesNotMatch(page,/data-action="export-format"/);
  assert.match(page,/data-action="coach" data-tool="plan"/);
  assert.doesNotMatch(taskPage([],'open','',true,today),/data-tool="plan"/);
});

test('restoring an invalid link fails validation while older unlinked tasks still load',()=>{
  const state=initialState(profiles[0]);
  state.tasks=saveTask([],{title,due:today,priority:'High'},'t1');
  assert.deepEqual(readProgress(state).tasks,state.tasks);
  for(const sourceLeadId of ['__proto__','prototype','constructor',' ',null,{}]){
    assert.throws(()=>readProgress({...state,tasks:[{...state.tasks[0],sourceLeadId}]}),/valid Hydra Stack progress backup/);
  }
});
