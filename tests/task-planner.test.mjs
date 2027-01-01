import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {paths} from '../dist/career-paths.mjs';
import {nextSteps} from '../dist/career-coach.mjs';
import {projects,projectByRole} from '../dist/planner-projects.mjs';
import {saveTask,normalizeTasks,setTaskCompleted,taskTitleLimit} from '../dist/tasks.mjs';
import {readProgress} from '../dist/workspace-backup.mjs';

const model=JSON.parse(readFileSync(new URL('../dist/career-model.json',import.meta.url)));
const profile={goal:'Data analyst',skills:['SQL','Tableau']};
const snapshot=tasks=>({tasks,leads:{},meetings:[],drafts:{}});
const plan=tasks=>nextSteps(model,profile,snapshot(tasks),()=>null);
const values={due:'',priority:'Medium',title:'Use local data',practiceRole:'Data analyst'};

test('the planner offers all 29 unique roles with the approved briefs and editable titles',()=>{
  assert.equal(projects.length,29);
  assert.deepEqual([...projectByRole.keys()].sort(),paths.map(p=>p.title).sort());
  assert.equal(new Set(projects.map(p=>p.title)).size,29);
  assert.ok(projects.every(p=>p.detail&&p.title.length<=taskTitleLimit));
  const {library,ideas}=plan([]);
  assert.equal(library.length,29);
  assert.equal(ideas[0].role,'Data analyst');
  assert.equal(ideas[0].title,'Build a dashboard with public data');
  assert.equal(ideas[0].detail,'Pick an industry and build a dashboard around a current issue. Use the data to show how you could help solve it as an analyst.');
});

test('renaming, completing and restoring a practice task preserves the brief and hides duplicate suggestions',()=>{
  let tasks=saveTask([],values,'practice');
  tasks=saveTask(tasks,{due:'2027-01-01',priority:'High',title:'Another name'},'practice');
  tasks=readProgress(snapshot(setTaskCompleted(tasks,'practice',true))).tasks;
  assert.equal(tasks[0].practiceRole,'Data analyst');
  assert.equal(tasks[0].title,'Another name');
  assert.equal(plan(tasks).library.length,28);
  assert.ok(!plan(tasks).ideas.some(x=>x.role==='Data analyst'));
  assert.equal(plan(tasks).queue.length,0);
  assert.equal(normalizeTasks([{...tasks[0],practiceRole:'unknown'}])[0].practiceRole,undefined);
  for(const title of [paths.find(p=>p.title==='Data analyst').project,projectByRole.get('Data analyst').title]){
    assert.ok(!plan([{title,completed:true}]).library.some(x=>x.role==='Data analyst'));
  }
});

test('tasks and the role browser work without waiting for suggestions, including more than three tasks',()=>{
  const tasks=['','2027-01-01','2026-12-01','2026-12-30','2026-12-30'].map((due,i)=>({
    due,priority:i===4?'High':'Low',id:String(i),title:'Example '+i
  }));
  const {queue,library}=nextSteps(null,profile,snapshot(tasks),()=>null,'2026-12-30');
  assert.deepEqual(queue.map(row=>row.task.id),['2','4','3','1','0']);
  assert.equal(library.length,29);
  assert.deepEqual(tasks.map(t=>t.id),['0','1','2','3','4']);
});

test('personal reminders and saved leads stay ahead of practice without excluding any roles',()=>{
  const state={...snapshot([]),leads:{open:{stage:'Saved',notes:'Check the deadline'},done:{stage:'Completed'}}};
  const {ideas,library}=nextSteps(model,{...profile,nextStep:'Update portfolio'},state,id=>({type:'job',title:id}));
  assert.equal(ideas[0].title,'Update portfolio');
  assert.match(ideas[1].title,/open.*Check the deadline/);
  assert.equal(ideas[2].role,'Data analyst');
  assert.equal(library.length,29);
});

test('Standard planner keeps the exact job key and ignores terminal applications even on an open board',()=>{
  const id='posting:https://example.org/42?x=a&y=b';
  const lead={type:'job',stage:'Waiting',posting:{url:id.slice(8)}};
  const state={...snapshot([]),leads:{[id]:lead}};
  const resolve=key=>({id:key,type:'job',title:'Analyst'});
  const ideas=(standard=true)=>nextSteps(null,profile,state,resolve,'2026-12-30',standard).ideas;
  for(const status of ['Interested','Applied','Interviewing','Offer']){
    lead.application=status;
    assert.equal(ideas()[0].sourceLeadId,id);
    assert.ok(!('sourceLeadId' in ideas(false)[0]));
  }
  for(const status of ['Rejected','Declined','Withdrawn']){
    lead.application=status;
    assert.deepEqual(ideas(),[]);
    assert.equal(ideas(false).length,1);
  }
  lead.application='Applied';
  lead.posting.url='https://example.org/another-job';
  assert.deepEqual(ideas(),[]);
});
