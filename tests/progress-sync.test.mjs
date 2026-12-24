import test from 'node:test';
import assert from 'node:assert/strict';
import {reconcile,exchange} from '../dist/progress-sync.mjs';
import {createWorkspaceStore} from '../dist/workspace-store.mjs';
import {exportWorkspace,readWorkspaceBackup,readProgress} from '../dist/workspace-backup.mjs';
import {customerProfile} from '../dist/account/profile.mjs';
import {initialState} from '../dist/core.mjs';
const user=customerProfile('first',{display_name:'Test',skills:[],career_goal:'Research'});
const id=user.id, blank=()=>readProgress(initialState(user));
const now=new Date().toISOString();
const task={id:'a',title:'Contact recruiter',due:'',priority:'Low',completed:false,createdAt:now};
const job={type:'job',stage:'Saved',savedAt:now,posting:{company:'Example',title:'Analyst',url:'https://example.org'},application:'Applied'};
const company={type:'company',stage:'Saved',savedAt:now};
const active=()=>true;
async function device(){
  let row;
  const store=createWorkspaceStore(()=>user,()=>({getItem:()=>null}),{request:(_,fn)=>fn()},async(_,fn)=>{
    row=fn?.(structuredClone(row))||row;
    return structuredClone(row);
  });
  await store.checkpoint(id,null,r=>({...r,sync:{enabled:true}}));
  return store;
}
test('customer backups retain posting, stage and application with no initials',()=>{
  const local={...initialState(user),leads:{a:job}};
  const backup=exportWorkspace(local);
  assert.deepEqual(readWorkspaceBackup(backup,user).state.leads,local.leads);
  assert.throws(()=>readWorkspaceBackup(backup,{...user,id:'other'}));
});
test('merges two browsers by identifier and field, excluding profile and files',()=>{
  const a={...blank(),leads:{job},tasks:[task]};
  const b=structuredClone(a),c=structuredClone(a);
  b.leads.job.notes='call'; c.leads.job.stage='Waiting';c.leads.other=company;
  b.tasks[0].completed=true;c.tasks[0].priority='High';
  c.drafts.person={followup:'Draft'}; b.meetings.push({id:'m',date:'',person:'Jo',topic:'Work',status:'Idea only'});
  const result=reconcile(a,b,c);
  assert.equal(result.leads.job.notes,'call');
  assert.equal(result.leads.job.stage,'Waiting');
  assert.equal(result.tasks[0].completed,true);
  assert.equal(result.tasks[0].priority,'High');
  assert.equal(result.meetings[0].person,'Jo');
  assert.equal(result.drafts.person.followup,'Draft');
  assert.deepEqual(result.leads.other,company);
  assert.deepEqual(readProgress({...result,profile:user,connections:['private']}),result);
});
test('deletions survive a stale copy. Concurrent edit requires a decision',()=>{
  const a={...blank(),tasks:[task]};
  assert.deepEqual(reconcile(a,a,blank()),blank());
  const b=structuredClone(a);b.tasks[0].completed=true;
  assert.throws(()=>reconcile(a,b,blank()),/Review/);
  assert.deepEqual(reconcile(a,b,blank(),(_,local)=>local),b);
});
test('offline work stays pending, then syncs to another device',async()=>{
  let revision=0,progress;
  const request=async p=>{
    if(!p.p_progress)return {revision,progress};
    assert.equal(p.p_expected,revision); progress=p.p_progress;return {revision:++revision};
  };
  const store=await device(),other=await device();
  await store.write(id,s=>{s.tasks.push(task);s.leads.a=job;});
  await assert.rejects(exchange({id,store,active,request:async()=>{throw Error('offline');}}));
  assert.equal(store.snapshot(id).tasks.length,1);
  await exchange({id,store,request,active});
  await exchange({id,store:other,request,active});
  assert.deepEqual(other.snapshot(id).leads.a,job);
  assert.equal(revision,1);
  assert.equal(progress.profile,undefined);
});
test('compare and swap failure preserves pending edits',async()=>{
  const store=await device();
  await store.write(id,s=>{s.leads.x=company;});
  await assert.rejects(exchange({id,store,active,request:async p=>p.p_progress?{conflict:true}:{revision:0}}));
  assert.deepEqual(store.snapshot(id).leads.x,company);
  assert.equal((await store.checkpoint(id,null)).sync.base,undefined);
});
test('late pull cannot replace a concurrent browser edit',async()=>{
  const store=await device();
  await assert.rejects(exchange({id,store,active,request:async()=>{
    await store.write(id,s=>s.tasks.push(task));
    return {revision:1,progress:{...blank(),leads:{a:job}}};
  }}));
  assert.equal(store.snapshot(id).tasks.length,1);
});
test('account switch after read cancels upload',async()=>{
  const store=await device();
  let signedIn=true,calls=0;
  await store.write(id,s=>s.tasks.push(task));
  await exchange({id,store,active:()=>signedIn,request:async()=>{calls++;signedIn=false;return {revision:0};}});
  assert.equal(calls,1);
});
test('manual contacts and custom events follow the owner, imported details do not',async()=>{
  const {contactFrom}=await import('../dist/own-contacts.mjs');
  const {customEvent}=await import('../dist/event-dossier.mjs');
  const a=blank(),b=blank();
  a.contacts.push(contactFrom({name:'Ada',company:'Sample'},'my-contact-1'));
  b.customEvents.push(customEvent({title:'Career fair',date:'2027-02-11'},'my-event-1'));
  const result=reconcile(blank(),a,b);
  assert.deepEqual(result.contacts,a.contacts);
  assert.deepEqual(result.customEvents,b.customEvents);
  assert.deepEqual(readProgress({...result,connectionDetails:{contact:'Private'},style:{}}),result);
});
