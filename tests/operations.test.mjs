import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../dist/operations/monitor.mjs',import.meta.url),'utf8');
test('read only, escapes titles, separates workers, clears on logout',async()=>{
 const elements={},calls=[];
 let auth;
 const document={getElementById:id=>elements[id]??={replaceChildren(){this.innerHTML='';}},addEventListener(){}};
 const data={counts:[{worker:'zal',lane:'Queue 7',kind:'Headlines',status:'done',n:4},
 {worker:'zal',lane:'Queue 7',kind:'Headlines',status:'stale',n:3},
 {worker:'jordan',lane:'Trials',kind:'General trials',status:'ready',n:8}],
 hours:[],recent:[{title:'<img onerror=alert(1)>',state:'draft',q:7}],paired:true,reports:0,at:new Date()};
 const client={auth:{onAuthStateChange(fn){auth=fn}},rpc(name){calls.push(name);return {abortSignal:async()=>({data})}}};
 const context={window:{supabase:{createClient:()=>client},addEventListener(){}},document,AbortSignal,
 setInterval(){},setTimeout,publicSettings:()=>({}),publicKey:'',projectUrl:''};
 vm.runInNewContext(source.replace(/^import .*$/gm,''),context);
 await elements.refresh.onclick();
 assert.deepEqual(calls,['hs_worker_overview']);
 assert.match(elements.cards.innerHTML,/4 of 4 drafted/);
 assert.match(elements.cards.innerHTML,/8 cases waiting/);
 assert.match(elements.recent.innerHTML,/&lt;img/);
 assert.doesNotMatch(elements.recent.innerHTML,/Networking report received/);
 // Only synthetic aggregate timestamps, no real worker claim or submission.
 data.lastJordan='2026-12-24T10:00:00Z';
 data.lastReport='2026-12-24T10:01:00Z';
 data.counts[2].n=7;
 data.counts.push({worker:'jordan',lane:'Trials',kind:'General trials',status:'done',n:1});
 await elements.refresh.onclick();
 assert.match(elements.cards.innerHTML,/1 of 8 drafted/);
 assert.match(elements.recent.innerHTML,/Networking draft saved/);
 assert.match(elements.recent.innerHTML,/Networking report received/);
 assert.deepEqual(calls,['hs_worker_overview','hs_worker_overview']);
 auth('SIGNED_OUT');
 assert.equal(elements.content.hidden,true);
 assert.equal(elements.recent.innerHTML,'');
});
