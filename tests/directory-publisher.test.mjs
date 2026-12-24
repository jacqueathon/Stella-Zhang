import test from 'node:test';
import assert from 'node:assert/strict';
import {githubIdentity,AUDIENCE,validateRows,boundedJson} from '../supabase/functions/priority-directory-publish/guard.mjs';

const now=1800000000;
const key=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const jwk={...await crypto.subtle.exportKey('jwk',key.publicKey),kid:'test',alg:'RS256',use:'sig'};
const keys=async()=>[jwk];
const good={iss:'https://token.actions.githubusercontent.com',aud:AUDIENCE,repository:'jacqueathon/Stella-Zhang',repository_id:'1453486926',repository_owner_id:'355166466',ref:'refs/heads/main',workflow_ref:'jacqueathon/Stella-Zhang/.github/workflows/priority-directory.yml@refs/heads/main',runner_environment:'github-hosted',event_name:'workflow_dispatch',iat:now-5,nbf:now-5,exp:now+295};
const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
async function token(claims={},header={}){
 const data=b64({alg:'RS256',kid:'test',...header})+'.'+b64({...good,...claims});
 const signature=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key.privateKey,Buffer.from(data));
 return data+'.'+Buffer.from(signature).toString('base64url');
}
test('only signed, current scheduled/manual directory workflow tokens pass',async()=>{
 assert.equal(await githubIdentity(await token(),keys,now),true);
 assert.equal(await githubIdentity(await token({event_name:'schedule'}),keys,now),true);
 for(const patch of [{repository_id:'99'},{repository_owner_id:'99'},{repository:'fork/Stella-Zhang'},{ref:'refs/heads/dev'},{workflow_ref:'jacqueathon/Stella-Zhang/.github/workflows/other.yml@refs/heads/main'},{aud:'other'},{iss:'https://other'},{event_name:'pull_request'},{runner_environment:'self-hosted'},{exp:now},{iat:now-1000},{nbf:now+60}]){
  assert.equal(await githubIdentity(await token(patch),keys,now),false,JSON.stringify(patch));
 }
 assert.equal(await githubIdentity(await token({}, {alg:'none'}),keys,now),false);
 assert.equal(await githubIdentity(await token({}, {kid:'unknown'}),keys,now),false);
 const signed=await token(),parts=signed.split('.');
 parts[1]=b64({...good,event_name:'schedule'});
 assert.equal(await githubIdentity(parts.join('.'),keys,now),false);
 assert.equal(await githubIdentity(signed,async()=>[],now),false);
 assert.equal(await githubIdentity('',keys,now),false);
});
const row={id:'net-'+'a'.repeat(24),name:'Synthetic Person',title:'Chief Technology Officer',company:'Edwards Lifesciences',school:'',topic:'Executive leadership',kind:'leadership',source_url:'https://www.edwards.com/about-us/our-leaders',checked_on:'2026-12-24'};
test('publisher accepts only valid bounded public records and rejects extra fields and unsafe sources',()=>{
 assert.deepEqual(validateRows([row],row.checked_on),[row]);
 for(const patch of [{published:true},{email:'a@b.com'},{name:'a@b.com'},{source_url:'https://www.edwards.com.evil.org/about-us/our-leaders'},{source_url:'https://www.edwards.com/about-us/our-leaders?x=1'},{company:'Different'},{checked_on:'2026-12-23'},{id:'invalid'}]){
  assert.throws(()=>validateRows([{...row,...patch}],row.checked_on),JSON.stringify(patch));
 }
 assert.throws(()=>validateRows([row,row],row.checked_on));
 assert.throws(()=>validateRows(Array(401).fill(row),row.checked_on));
 assert.deepEqual(validateRows([],row.checked_on),[]);
});
test('bounded request reader does not accept oversized or malformed bodies',async()=>{
 assert.deepEqual(await boundedJson(new Request('https://example.test',{method:'POST',body:'[]'})),[]);
 await assert.rejects(()=>boundedJson(new Request('https://example.test',{method:'POST',body:'x'.repeat(262145)})));
 await assert.rejects(()=>boundedJson(new Request('https://example.test',{method:'POST',body:'not JSON'})));
});

test('expanded sources match server and frontend policies exactly and reject mismatched companies', async()=>{
 const {readFile}=await import('node:fs/promises');
 const manifest=JSON.parse(await readFile(new URL('../collectors/directory/sources.json',import.meta.url),'utf8'));
 const {leadershipSources:server}=await import('../supabase/functions/priority-directory-publish/source-policy.mjs');
 const {leadershipSources:client}=await import('../dist/directory-source-policy.mjs');
 const {directoryPeople}=await import('../dist/priority-directory.mjs');
 assert.deepEqual(server,client);
 assert.deepEqual(server,Object.fromEntries(manifest.map(x=>[x.url,x.company])));
 for(const source of manifest){
   const record={...row,company:source.company,source_url:source.url};
   assert.deepEqual(validateRows([record],row.checked_on),[record]);
   assert.equal(directoryPeople([],[record]).length,1);
   assert.throws(()=>validateRows([{...record,company:'Unverified'}],row.checked_on));
   assert.throws(()=>validateRows([{...record,source_url:source.url+'/unapproved'}],row.checked_on));
 }
});
