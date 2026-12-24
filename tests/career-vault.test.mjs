import test from 'node:test';
import assert from 'node:assert/strict';
import {careerVaultEnabled,careerSnapshot,prepareCareer,exchangeCareer,validateCareer,reconcileCareer} from '../dist/career-vault.mjs';
import {prepareProgressSync,exchange} from '../dist/progress-sync.mjs';
import {createWorkspaceStore} from '../dist/workspace-store.mjs';
import {customerProfile} from '../dist/account/profile.mjs';
import {rankJobs,initialState} from '../dist/core.mjs';
import {customEvent,buildDossier} from '../dist/event-dossier.mjs';
import {normalizeStyle,styleQuestions} from '../dist/career-style.mjs';
import {resumeVaultRequest} from '../dist/account/resume-vault-store.mjs';
const A=customerProfile('test-a',{display_name:'Test A',skills:['SQL'],career_goal:'Analytics'});
const B=customerProfile('test-b',{display_name:'Test B',skills:[],career_goal:'Finance'});
const id=A.id, active=()=>true;
const source='Test Person\nEXPERIENCE\nAcme | Analyst\n- Analysed 10 reports\n- Built a dashboard';
const tailored=source.replace('- Analysed 10 reports\n- Built a dashboard','- Built a dashboard\n- Analysed 10 reports');
const style=normalizeStyle({answers:Object.fromEntries(styleQuestions.map(q=>[q.id,q.options[0].key])),completedAt:'2026-12-24T00:00:00Z'});
const event=customEvent({title:'Synthetic analytics event',date:'2027-02-11',description:'Analytics and SQL'},'my-event-synthetic');
const stored={text:tailored,savedAt:'2026-12-24T00:00:00Z'};
const jobs=[{id:'synthetic',tags:['SQL'],region:'California',start:'August 2027'}];
function device(user=A,legacy=null){
 let record;
 return createWorkspaceStore(()=>user,()=>({getItem:()=>legacy?JSON.stringify(legacy):null}),{request:(_,fn)=>fn()},async(_,fn)=>{
   record=fn?.(structuredClone(record))||record;
   return structuredClone(record);
 });
}
function server(){
 const career=new Map(),progress=new Map();
 return {
  career:owner=>async req=>{
   const row=career.get(owner)||null;
   if(req.read)return structuredClone(row);
   if((row?.revision||0)!==req.expected)throw Error('CAS conflict');
   career.set(owner,{revision:req.expected+1,payload:structuredClone(req.payload)});
   return {revision:req.expected+1};
  },
  progress:owner=>async req=>{
   const row=progress.get(owner)||{revision:0};
   if(!req.p_progress)return structuredClone(row);
   if(row.revision!==req.p_expected)return {conflict:true};
   progress.set(owner,{revision:row.revision+1,progress:structuredClone(req.p_progress)});
   return {revision:row.revision+1};
  }
 };
}
async function sync(store,remote,user=A){
 const id=user.id;
 await prepareCareer({id,store,active});
 await prepareProgressSync({id,store,local:await store.checkpoint(id,null),active});
 await exchangeCareer({id,store,active,request:remote.career(id)});
 await exchange({id,store,active,request:remote.progress(id)});
}
test('default on: browser A migrates legacy data and browser B restores all four; unrelated matching unchanged',async()=>{
 assert.equal(careerVaultEnabled,true);
 const old={...initialState(A),resumeText:source,companies:{acme:{people:[{id:'p',name:'Local only'}],resumes:{job:stored}}},style,customEvents:[event]};
 const one=device(A,old),two=device(A),other=device(B),remote=server();
 const rank=rankJobs(jobs,A);
 await sync(one,remote);
 assert.equal((await one.checkpoint(id,null)).careerVault.enabled,true);
 assert.equal((await one.checkpoint(id,null)).sync.enabled,true);
 assert.equal((await one.checkpoint(id,null)).careerVault.originalLocal.resumeText,source);
 await sync(two,remote);
 const state=two.snapshot(id);
 assert.equal(state.resumeText,source);
 assert.equal(state.companies.acme.resumes.job.text,tailored);
 assert.deepEqual(state.style,style);
 assert.deepEqual(state.customEvents,[event]);
 assert.deepEqual(buildDossier(state.customEvents[0],state.profile,{today:'2026-12-24'}).relevance,buildDossier(event,A,{today:'2026-12-24'}).relevance);
 assert.deepEqual(rankJobs(jobs,state.profile),rank);
 assert.equal(one.snapshot(id).companies.acme.people[0].name,'Local only');
 assert.equal(state.companies.acme.people,undefined);
 await sync(other,remote,B);
 assert.equal(other.snapshot(B.id).resumeText,undefined);
 assert.equal(other.snapshot(B.id).style,undefined);
 assert.deepEqual(other.snapshot(B.id).customEvents||[],[]);
});
test('offline local save, reconnect and two independent domain changes merge',async()=>{
 const a=device(),b=device(),remote=server();
 await sync(a,remote);await sync(b,remote);
 await a.write(id,s=>{s.resumeText=source});
 await assert.rejects(exchangeCareer({id,store:a,active,request:async()=>{throw Error('offline')}}));
 assert.equal(a.snapshot(id).resumeText,source);
 await b.write(id,s=>{s.style=style});
 await sync(b,remote);await sync(a,remote);await sync(b,remote);
 assert.equal(b.snapshot(id).resumeText,source);assert.deepEqual(a.snapshot(id).style,style);
});
test('different initial originals preserve both; explicit choice needs recovery copy',async()=>{
 const a=device(),b=device(),remote=server();
 await a.write(id,s=>s.resumeText=source);
 await b.write(id,s=>s.resumeText=tailored);
 await sync(a,remote);
 await prepareCareer({id,store:b,active});
 await assert.rejects(exchangeCareer({id,store:b,active,request:remote.career(id)}),/conflict/);
 assert.equal(b.snapshot(id).resumeText,tailored);
 const copies=(await b.checkpoint(id,null)).careerVault.conflictRecovery;
 assert.equal(copies.local.resumeText,tailored);assert.equal(copies.remote.resumeText,source);
 await exchangeCareer({id,store:b,active,request:remote.career(id),choose:()=> 'cloud'});
 assert.equal(b.snapshot(id).resumeText,source);
 assert.equal((await b.checkpoint(id,null)).careerVault.conflictRecovery.local.resumeText,tailored);
});
test('account change after read prevents upload; bad payload cannot change profile',async()=>{
 const store=device();
 await store.write(id,s=>s.resumeText=source);
 await prepareCareer({id,store,active});
 let signed=true,calls=0;
 await exchangeCareer({id,store,active:()=>signed,request:async()=>{calls++;signed=false;return null;}});
 assert.equal(calls,1);
 assert.throws(()=>validateCareer({...careerSnapshot(store.snapshot(id)),profile:{skills:['changed']}}));
});
test('restore pauses both sync paths, preserves previous export; explicit resume required',async()=>{
 const store=device(),remote=server();await sync(store,remote);
 await store.write(id,s=>s.resumeText=source);
 await store.write(id,s=>s.resumeText=tailored,{restore:true,durable:true});
 const row=await prepareCareer({id,store,active});
 assert.equal(row.careerVault.enabled,false);assert.equal(row.sync.enabled,false);
 assert.equal(await exchangeCareer({id,store,active,request:remote.career(id)}),undefined);
 assert.equal(store.snapshot(id).resumeText,tailored);
});
test('signed-in API explicitly binds owner on insert, guards session switches and CAS',async()=>{
 let inserted,tableName;
 const chain={insert(value){inserted=value;return this},select(){return this},single(){return this},abortSignal(){return Promise.resolve({data:{revision:1}})}};
 let valid=true;
 const request=resumeVaultRequest({from(name){tableName=name;return chain}},'synthetic-owner',()=>valid);
 await request({expected:0,payload:{resumeText:source,packages:{},style}});
 assert.equal(tableName,'customer_resume_vault');assert.equal(inserted.owner_id,'synthetic-owner');
 valid=false;await assert.rejects(request({expected:0,payload:{} }),/Account changed/);
});

test('in-progress questionnaire saves can upload while editor is open; cloud pull waits',async()=>{
 const a=device(),b=device(),remote=server();
 await sync(a,remote);await sync(b,remote);
 await a.write(id,s=>{s.style=style});
 await exchangeCareer({id,store:a,active,canApply:()=>false,request:remote.career(id)});
 const result=await exchangeCareer({id,store:b,active,canApply:()=>false,request:remote.career(id)});
 assert.equal(result,undefined);assert.equal(b.snapshot(id).style,undefined);
 await exchangeCareer({id,store:b,active,canApply:()=>true,request:remote.career(id)});
 assert.deepEqual(b.snapshot(id).style,style);
});
