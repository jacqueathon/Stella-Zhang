import test from 'node:test';
import assert from 'node:assert/strict';
import {boardContent} from '../dist/progress-view.mjs';
import {taskWidget} from '../dist/tasks-view.mjs';
import {readProgress} from '../dist/workspace-backup.mjs';
import {reconcile} from '../dist/progress-sync.mjs';

const url='https://jobs.lever.co/sample/42?dep=risk&loc=us';
const id='posting:'+url;
const title='Credit Risk Analyst', company='Pacific Life';
const now=Date.parse('2026-12-30T13:00:00Z'), stamp=new Date(now).toISOString();
const lead={stage:'Waiting',type:'job',application:'Applied',savedAt:stamp,posting:{title,company,url}};
const task={id:'task1',sourceLeadId:id,title:'Follow up',due:'',priority:'High',createdAt:stamp,completed:false};
const leads={[id]:lead};
const record=key=>leads[key]&&{id:key,...lead.posting,type:'job'};
const context={leads,tasks:[task],record,now};
const live={title,company,url,checked:stamp,excerpt:'Assess credit risk.'};

test('large boards keep every job reachable and only build the active editor',()=>{
  const jobs=Array.from({length:100},(_,i)=>({id:'job-'+i,item:record(id),title,lead,expanded:i===95}));
  const board=boardContent(new Map([['Waiting',jobs]]),{customer:true,icon:()=>'',progressCard:x=>x});
  assert.equal(board.match(/data-saved-id=/g).length,100);
  assert.equal(board.match(/data-action="connected-role"/g).length,100);
  assert.equal(board.match(/data-application=/g).length,100);
  assert.deepEqual(board.match(/data-stage="[^"]+"/g),['data-stage="job-95"']);
  assert.match(board,/data-action="lead-to-task" data-id="job-95"/);
});

test('opening Practice does not collect linked tasks until the overview needs them',async()=>{
  const {connectedRole}=await import('../dist/connected-role.mjs');
  let reads=0;
  const lazy={...task,get sourceLeadId(){reads++;return id;}};
  const role=connectedRole(id,{...context,tasks:[lazy]});
  assert.equal(role.job.title,title);
  assert.equal(reads,0);
  assert.deepEqual(role.tasks.map(entry=>entry.id),[task.id]);
  assert.ok(reads>0);
});

test('long columns render in order, count every match and keep the active job reachable',()=>{
  const jobs=Array.from({length:100},(_,i)=>({id:'job-'+i,item:record(id),title,lead}));
  const pages=new Map();
  const render=keep=>boardContent(new Map([['Waiting',jobs]]),{customer:true,icon:()=>'',progressCard:x=>x,pages,keep});
  const first=render();
  assert.match(first,/Waiting <span>100<\/span>/);
  assert.equal(first.match(/data-saved-id=/g).length,6);
  const page=pages.get('Waiting');
  assert.equal(page.remaining.length,94);
  assert.match(page.render(page.remaining[0]),/data-saved-id="job-6"/);
  const again=render(key=>key==='job-42');
  assert.match(again,/data-saved-id="job-42"/);
  assert.equal(pages.get('Waiting').remaining[0].id,'job-43');
});

test('job cards surface the first unfinished To-do in the same order and keep details under Manage',()=>{
  const card={id,lead,title,item:record(id),expanded:true};
  const render=tasks=>boardContent(new Map([['Waiting',[card]]]),{customer:true,icon:()=>'',progressCard:x=>x,tasks});
  const html=render([
    {...task,title:'Later',due:'2027-01-12'},
    {...task,title:'Completed',completed:true,due:'2027-01-01'},
    {...task,title:'Other role',sourceLeadId:id+'2',due:'2027-01-01'},
    {...task,title:'Lower priority',due:'2027-01-05',priority:'Low'},
    {...task,title:'Review <risk>',due:'2027-01-05'}
  ]);
  const front=html.split('class="pg-editor"')[0];
  assert.match(front,/Next follow-up/);
  assert.match(front,/Jan 5/);
  assert.match(front,/Review &lt;risk&gt;/);
  assert.doesNotMatch(front,/Other role|Later|Lower priority|Saved Dec/);
  assert.match(front,/>Open role /);
  assert.match(html,/Follow-ups · 3 open · 1 completed/);
  assert.match(render([task]),/Follow up/);
  assert.match(render([{...task,completed:true}]),/All follow-ups complete/);
  assert.doesNotMatch(render([]),/Next follow-up/);
});

test('the primary action follows the application status and never advances the board',async()=>{
  const {roleOverview}=await import('../dist/connected-role.mjs');
  for(const [status,label] of Object.entries({Interested:'Review job fit',Applied:'Schedule follow-up',
    Interviewing:'Practice interview',Offer:'Review offer',Rejected:'Find similar roles',
    Declined:'Find similar roles',Withdrawn:'Find similar roles'})){
    const source={...lead,application:status};
    const html=roleOverview({id,lead:source,job:live,url,tasks:[task]},()=>'',now);
    assert.equal(html.match(/class="cr-primary"/g)?.length,1);
    assert.match(html,new RegExp('class="cr-primary"[^>]*>'+label));
    assert.equal(html.match(/data-pane="practice"/g)?.length,1);
    assert.equal(html.match(/data-action="lead-to-task"/g)?.length,1);
    assert.match(html,/value="0" max="1"/);
    assert.equal(source.stage,'Waiting');
  }
});

test('signed-in job cards open that role without replacing Manage or application controls',()=>{
  const card={id,lead,title,item:record(id)};
  const render=customer=>boardContent(new Map([['Waiting',[card]]]),{customer,icon:()=>'',progressCard:x=>x});
  assert.match(render(true),/data-action="connected-role" data-id="posting:https:[^"]*42\?dep=risk&amp;loc=us"/);
  assert.match(render(true),/data-action="progress-manage"/);
  assert.match(render(true),/data-application=/);
  assert.doesNotMatch(render(false),/data-action="connected-role"/);
});

test('Up next links the current task to its saved job and handles removal',()=>{
  assert.match(taskWidget([task],leads),/data-action="open-saved" data-id="posting:https:[^"]*42\?dep=risk&amp;loc=us"/);
  assert.doesNotMatch(taskWidget([task],{}),/data-action="open-saved"/);
});

test('practice uses only a recent match for the exact role, excluding stale or ambiguous postings',async()=>{
  const {connectedRole}=await import('../dist/connected-role.mjs');
  const open=jobs=>connectedRole(id,{...context,jobs}).job;
  assert.equal(open([live]).excerpt,'Assess credit risk.');
  for(const jobs of [[],[live,live],[{...live,url:url+'-2'}],[{...live,company:'Other'}],
    [{...live,title:'Senior Analyst'}],[{...live,checked:'invalid'}],
    [{...live,checked:new Date(now-86400000).toISOString()}],[{...live,checked:new Date(now+1000).toISOString()}]]){
    const job=open(jobs);
    assert.equal(job.savedOnly,true);
    assert.equal(job.excerpt,undefined);
    assert.equal(job.title,title);
  }
  assert.equal(connectedRole(id,{...context,leads:{}}),null);
  assert.equal(connectedRole('constructor',context),null);
  assert.equal(connectedRole(id,{...context,leads:{[id]:{...lead,posting:{...lead.posting,url:'https://wrong.test'}}}}),null);
});

test('sync and JSON preserve exact follow-ups even when two postings have the same title and employer',async()=>{
  const {connectedRole}=await import('../dist/connected-role.mjs');
  const second=url+'2',key='posting:'+second;
  const saved={...leads,[key]:{...lead,posting:{title,company,url:second}}};
  const tasks=[task,{...task,id:'done',completed:true},{...task,id:'other',sourceLeadId:key},{...task,id:'free',sourceLeadId:undefined}];
  const empty={leads:{},tasks:[],drafts:{},contacts:[],customEvents:[],meetings:[]};
  const remote=readProgress(JSON.parse(JSON.stringify({...empty,leads:saved,tasks})));
  const synced=reconcile(empty,empty,remote);
  const before=JSON.stringify(synced);
  const result=connectedRole(id,{...synced,record:k=>({id:k,...saved[k].posting,type:'job'})});
  assert.deepEqual(result.tasks.map(t=>t.id),['task1','done']);
  assert.equal(result.related[0].id,key);
  assert.equal(result.lead.application,'Applied');
  assert.equal(JSON.stringify(synced),before);
});

test('Explore keeps only recent, exact, same-session descriptions and never writes them to the search state',async()=>{
  const {rememberBrief,connectedRole}=await import('../dist/connected-role.mjs');
  const feed={},job={title,company,url,excerpt:'Review portfolios.',observedLabel:'Dec 28',collected:true};
  rememberBrief(feed,job,now);
  const get=(session,at=now)=>connectedRole(id,{...context,feed:session,now:at}).job;
  assert.equal(get(feed).excerpt,'Review portfolios.');
  assert.deepEqual(feed,{});
  assert.equal(get({}).savedOnly,true);
  assert.equal(get(feed,now+86400000).savedOnly,true);
  rememberBrief(feed,{...job,title:'Different job'},now);
  assert.equal(get(feed).savedOnly,true);
  for(let n=0;n<20;n++)rememberBrief(feed,{...job,url:url+n},now);
  assert.equal(get(feed).savedOnly,true);
});

test('role view escapes titles, task text and notes, and drops unsafe posting links',async()=>{
  const {connectedRole,roleOverview}=await import('../dist/connected-role.mjs');
  const url='javascript:alert(1)',key='posting:'+url;
  const posting={url,company:'<img src=x>',title};
  const role=connectedRole(key,{leads:{[key]:{...lead,notes:'<b>private</b>',posting}},
    tasks:[{...task,sourceLeadId:key,title:'<script>text</script>'}],
    record:()=>({...posting,type:'job',id:key})});
  const html=roleOverview(role,()=>'',now);
  assert.doesNotMatch(html,/<script>|<img|<b>private|href="javascript:/);
  assert.match(html,/&lt;script&gt;/);
});
