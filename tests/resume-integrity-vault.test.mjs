import test from 'node:test';
import assert from 'node:assert/strict';
import {parseResume,resumeText,tailorResume} from '../dist/company-package.mjs';
import {verifyResume} from '../dist/resume-integrity.mjs';
import {resumeSnapshot,applyVault,validatedVault,decideVault,exchangeVault,resumeVaultEnabled} from '../dist/resume-vault.mjs';
const source='Jane Doe\nEXPERIENCE\nAcme | Analyst\n- Managed 10 campaigns\n- Analysed sales\nBeta | Intern\n- Built reports\nSKILLS\nTools: Excel, SQL, Python';
const sorted=source.replace('- Managed 10 campaigns\n- Analysed sales','- Analysed sales\n- Managed 10 campaigns').replace('Excel, SQL, Python','Python, SQL, Excel');
const blank={resumeText:'',packages:{}};
const vault={resumeText:source,packages:{}};
test('normal Mike-generated resume and reordering pass',()=>{
 assert.equal(verifyResume(source,sorted).verified,true);
 assert.equal(verifyResume(source,resumeText(tailorResume(parseResume(source),{requirements:[]}).resume)).verified,true);
});
test('changed figures, added skills, new bullets, deleted claims and misattribution fail',()=>{
 for (const changed of [source.replace('10 campaigns','100 campaigns'),source.replace('Python','Python, R'),source.replace('- Built reports','- Built reports\n- Led 20 people'),source.replace('- Managed 10 campaigns\n',''),source.replace('Acme | Analyst','Beta | Analyst'),source.replace('- Managed 10 campaigns\n','').replace('- Built reports','- Built reports\n- Managed 10 campaigns')]){
  assert.equal(verifyResume(source,changed).verified,false,changed);
 }
});
test('blank/malformed source fails',()=>assert.equal(verifyResume('',source).verified,false));
test('snapshot excludes people, matching, tasks and unrelated data',()=>{
 const state={resumeText:source,companies:{acme:{people:[{id:'a',name:'Private',stage:'contact'}],resumes:{posting:{text:sorted,savedAt:'2026-12-24'}}}},tasks:[{private:true}],profile:{secret:true}};
 const snap=resumeSnapshot(state);
 assert.equal(snap.packages.acme.people,undefined);
 assert.equal(snap.tasks,undefined);
 assert.deepEqual(validatedVault(snap),snap);
 applyVault(state,blank);
 assert.equal(state.companies.acme.people[0].name,'Private');assert.deepEqual(state.tasks,[{private:true}]);
});
test('invalid cloud payload cannot introduce unrelated fields',()=>assert.throws(()=>validatedVault({...vault,profile:{}})));
test('three-way resolution and initial conflict',()=>{
 assert.deepEqual(decideVault(blank,vault,null),vault);
 assert.deepEqual(decideVault(vault,blank,null),vault);
 assert.throws(()=>decideVault(vault,{...vault,resumeText:sorted},null),/conflict/);
 assert.deepEqual(decideVault(vault,blank,vault),blank);
});
const harness=(state,cloud,metadata={})=>{
 let record={revision:0,state:structuredClone(state),resumeVault:metadata};let row=structuredClone(cloud),writes=0;
 const store={async checkpoint(id,expected,fn){assert.equal(id,'account-test');if(expected!==null&&record.revision!==expected)throw Error('Local changes pending');if(fn){record=fn(structuredClone(record));record.revision++;}return structuredClone(record);}};
 const request=async req=>{if(req.read)return structuredClone(row);writes++;if((row?.revision||0)!==req.expected)throw Error('Cloud changed');row={revision:req.expected+1,payload:structuredClone(req.payload)};return {revision:row.revision};};
 return {store,request,read:()=>({record,row,writes})};
};
test('legacy copy not uploaded before sign-in disclosure/save; explicit save syncs',async()=>{
 const h=harness({resumeText:source,companies:{}},null);const args={id:'account-test',...h,active:()=>true};
 assert.equal((await exchangeVault(args)).pending,true);assert.equal(h.read().writes,0);
 await exchangeVault({...args,allowUpload:true});assert.equal(h.read().writes,1);assert.equal(h.read().row.payload.resumeText,source);
});
test('new device pulls cloud without uploading',async()=>{
 const h=harness({resumeText:'',companies:{}},{revision:1,payload:vault});
 assert.equal((await exchangeVault({id:'account-test',...h,active:()=>true})).changed,true);
 assert.equal(h.read().record.state.resumeText,source);assert.equal(h.read().writes,0);
});
test('account change halts transfer',async()=>{
 const h=harness({resumeText:source,companies:{}},null);
 await exchangeVault({id:'account-test',...h,active:()=>false,allowUpload:true});
 assert.equal(h.read().writes,0);
});
test('different copies are retained without replacement or upload',async()=>{
 const h=harness({resumeText:source,companies:{}},{revision:1,payload:{...vault,resumeText:sorted}});
 await assert.rejects(exchangeVault({id:'account-test',...h,active:()=>true}),/conflict/);
 assert.equal(h.read().writes,0);assert.equal(h.read().record.state.resumeText,source);
 assert.equal(h.read().record.resumeVault.conflictRecovery.remote.resumeText,sorted);
});
test('staging gate remains disabled',()=>assert.equal(resumeVaultEnabled,false));
