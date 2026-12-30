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
