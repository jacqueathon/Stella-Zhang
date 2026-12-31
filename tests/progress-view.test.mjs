import test from 'node:test';
import assert from 'node:assert/strict';
import {dashboardHistory} from '../dist/dashboard-history.mjs';
import {filterBoard,initialFilters,suggestedStage,followUpCounts,boardContent} from '../dist/progress-view.mjs';
import {groupProgress} from '../dist/progress.mjs';

test('filters combine with text search, preserving independent stages and identical job titles',()=>{
  const leads={
    old:{type:'job',stage:'Saved',savedAt:'2026-01-03'},
    recent:{type:'job',stage:'Saved',savedAt:'2026-01-06',application:'Applied'},
    other:{type:'job',stage:'Waiting',savedAt:'2026-01-07',application:'Applied'},
    person:{type:'person',stage:'Waiting',savedAt:'2026-01-09'}
  };
  const resolve=id=>({title:'Analyst',company:id,type:leads[id].type});
  const filter=(overrides,term='')=>filterBoard(groupProgress(leads,resolve,term),{...initialFilters(),...overrides});
  const keys=groups=>[...groups.values()].flat().map(e=>e.id);
  assert.deepEqual(keys(filter({})),['recent','old','person','other']);
  assert.deepEqual(keys(filterBoard(groupProgress(leads,resolve,''),initialFilters(),'other')),
    ['recent','old','other','person']);
  assert.deepEqual(keys(filter({status:'Interested'})),['old']);
  assert.deepEqual(keys(filter({kind:'person'})),['person']);
  assert.deepEqual(keys(filter({stage:'Waiting',status:'Applied'})),['other']);
  assert.deepEqual(keys(filter({status:'Applied'},'recent')),['recent']);
  assert.deepEqual(keys(filter({kind:'event'})),[]);
});

test('application updates only suggest moves, respecting manually chosen stages',()=>{
  const job={type:'job',stage:'Saved',application:'Applied'};
  assert.equal(suggestedStage(job),'Waiting');
  assert.equal(job.stage,'Saved');
  assert.equal(suggestedStage({...job,application:'Interviewing'}),'In progress');
  assert.equal(suggestedStage({...job,stage:'In progress'}),'');
  assert.equal(suggestedStage({...job,application:'Withdrawn'}),'Completed');
  assert.equal(suggestedStage({...job,stage:'Completed'}),'');
  assert.equal(suggestedStage({...job,type:'person'}),'');
});

test('follow-ups count exact links only and preserve notes and escaped titles',()=>{
  const tasks=[{sourceLeadId:'a',completed:true},{sourceLeadId:'a',completed:false},
    {sourceLeadId:'b',completed:false},{title:'Analyst',practiceRole:'Accountant'}];
  assert.deepEqual([...followUpCounts(tasks)],[['a',{completed:1,open:1}],['b',{completed:0,open:1}]]);
  const entry={id:'a',expanded:true,title:'Analyst <i>',item:{type:'job',company:'Data & Co'},lead:{notes:'Email <name>',stage:'Waiting'}};
  const html=boardContent(new Map([['Waiting',[entry]]]),{customer:true,icon:()=>'',progressCard:v=>v,tasks});
  assert.match(html,/Follow-ups · 1 open · 1 completed/);
  assert.match(html,/Email &lt;name&gt;/);
  assert.match(html,/Analyst &lt;i&gt;/);
  assert.match(html,/Data &amp; Co/);
});

test('initials identify the employer or saved item and stay out of its accessible name',()=>{
  const entries=[
    {type:'job',title:'Analyst',company:'Élan & Co'},
    {type:'job',title:'Store Manager',company:'  '},
    {type:'person',title:'Ari Reed',company:'Rivian'},
    {type:'company',title:'Beacon Labs',company:'ATLAS.ai company insight'},
    {type:'event',title:'Spring Career Fair'}
  ].map((item,i)=>({id:String(i),title:item.title,item,lead:{stage:'Saved'}}));
  const html=boardContent(new Map([['Saved',entries]]),{customer:true,icon:()=>'',progressCard:v=>v});
  const tiles=[...html.matchAll(/class="pg-initials" aria-hidden="true">([^<]+)</g)];
  assert.deepEqual(tiles.map(m=>m[1]),['ÉC','SM','AR','BL','SC']);
  assert.equal(html.match(/class="pg-status" data-status="Interested"/g)?.length,2);
});

test('Back returns to the exact result without writing posting IDs or searches into history',()=>{
  const entries=[];
  const history={get state(){return entries.at(-1);},pushState(s){entries.push(s);}};
  const nav=dashboardHistory(history,'account1');
  const place={postingId:'posting:https://jobs.lever.co/team/private',params:{keywords:'designer'},top:942};
  nav.write({view:'jobs',jobTab:'feed'});
  nav.remember(place);
  nav.write({view:'progress'});
  nav.remember({savedId:place.postingId});
  nav.write({view:'jobs',jobTab:'feed'});
  assert.equal(nav.recall(entries[2]),undefined);
  assert.deepEqual(nav.recall(entries[0]),place);
  assert.equal(nav.recall(entries[1]).savedId,place.postingId);
  assert.equal(dashboardHistory(history,'account2').recall(entries[0]),undefined);
  assert.doesNotMatch(JSON.stringify(entries),/designer|lever|private|942/);
});
