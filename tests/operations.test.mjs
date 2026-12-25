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
 const ops={checked:data.at,intake:{new:9,review:1},files:{done:15,pending:69,total:84},
 targets:[{name:'<company>',dated:5,quarters:2},{name:'B',dated:0,quarters:0}],
 outlook:{as_of:data.at,rows:[1,2,3,4].map(quarter=>({employer:'<company>',quarter,year:2027,samples:3,probability:0}))}};
 const client={auth:{onAuthStateChange(fn){auth=fn}},rpc(name){calls.push(name);return {abortSignal:async()=>({data:name==="hs_ops_backlog"?ops:data})}}};
 const context={rating:f=>f?.reviewed?"Low":"Unrated",fetch:async()=>({ok:true,json:async()=>({})}),window:{supabase:{createClient:()=>client},addEventListener(){}},document,AbortSignal,
 setInterval(){},setTimeout,publicSettings:()=>({}),publicKey:'',projectUrl:''};
 vm.runInNewContext(source.replace(/^import .*$/gm,''),context);
 await elements.refresh.onclick();
 assert.deepEqual(calls,['hs_worker_overview','hs_ops_backlog']);
 assert.match(elements.cards.innerHTML,/4 of 4 drafted/);
 assert.match(elements.cards.innerHTML,/8 cases waiting/);
 assert.match(elements.recent.innerHTML,/&lt;img/);
 // Unchanged totals must not trigger another animation.
 assert.doesNotMatch(elements.cards.innerHTML,/class="[^"]*changed/);
 data.counts[2].n=7;
 data.counts.push({worker:'jordan',lane:'Trials',kind:'General trials',status:'done',n:1});
 await elements.refresh.onclick();
 assert.match(elements.cards.innerHTML,/1 of 8 drafted/);
 assert.deepEqual(calls,['hs_worker_overview','hs_ops_backlog','hs_worker_overview','hs_ops_backlog']);
 assert.match(elements.pending.innerHTML,/1 \/ 2/);
 assert.match(elements.gaps.innerHTML,/&lt;company&gt;/);
 assert.match(elements.gaps.innerHTML,/Experimental/);
 ops.outlook.rows.pop();
 await elements.refresh.onclick();
 assert.match(elements.pending.innerHTML,/5 missing quarters/);
 ops.outlook.rows[0].validation='prospective-v1';
 ops.outlook.rows[0].issued_at=data.at;
 await elements.refresh.onclick();
 assert.match(elements.gaps.innerHTML,/Validated/);
 ops.checked=ops.outlook.as_of='2027-10-01T08:00:00Z';
 await elements.refresh.onclick();
 assert.match(elements.gaps.innerHTML,/2028 hiring waves/);
 ops.outlook=null;
 await elements.refresh.onclick();
 assert.match(elements.pending.innerHTML,/Coverage unavailable/);
 assert.match(elements.gaps.innerHTML,/Unknown/);
 client.rpc=name=>({abortSignal:async()=>name==='hs_ops_backlog'?{error:true}:{data}});
 await elements.refresh.onclick();
 assert.match(elements.pending.innerHTML,/Intake unavailable/);
 assert.equal(elements.content.hidden,false);
 auth('SIGNED_OUT');
 assert.equal(elements.pending.innerHTML,'');
 assert.equal(elements.gaps.innerHTML,'');
 assert.equal(elements.content.hidden,true);
 assert.equal(elements.recent.innerHTML,'');
});
