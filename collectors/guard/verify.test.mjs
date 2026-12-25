import {test} from 'node:test';
import assert from 'node:assert/strict';
import {probe,endpoint,alerts} from './verify.mjs';
const data={id:'board',provider:'greenhouse',token:'example',targets:{a:'123',b:'456'}};
const one={title:'Analyst',id:123};
test('fixed hosts only, rejects Workday, path and arbitrary URL input',()=>{
 for(const token of ['https://bad.test','../jobs','x?redirect','..'])assert.throws(()=>endpoint('ashby',token,0));
 assert.throws(()=>endpoint('workday','example',0));
 assert.equal(new URL(endpoint('ashby','rivianvw.tech',0)).hostname,'api.ashbyhq.com');
});
test('only complete responses return evidence',async()=>{
 const result=await probe(data,async()=>({jobs:[one],meta:{total:1}}));
 assert.equal(result.checks.a.present,true);
 assert.equal(result.checks.b.present,false);
 for(const body of [{jobs:[]},{jobs:[one,one]},{jobs:[one],meta:{total:2}},{jobs:[{}]},{jobs:[one],next:'another'},{jobs:[one],more:true}]){
  assert.deepEqual(await probe(data,async()=>body),{id:'board',outcome:'incomplete'});
 }
});
test('rate limits fail closed and preserve Retry-After',async()=>{
 assert.deepEqual(await probe(data,async()=>{throw Object.assign(Error(),{limited:true,retry:120000})}),
  {id:'board',outcome:'limited',retry:120000});
 assert.equal((await probe(data,async()=>{throw Error()})).outcome,'failed');
});
test('Lever checks all pages and detects repetition',async()=>{
 const page=Array.from({length:100},(_,i)=>({id:i,text:'Example'}));
 const board={...data,provider:'lever'};
 assert.equal((await probe(board,async url=>url.includes('skip=100')?[one]:page)).checks.a.present,true);
 assert.equal((await probe(board,async()=>page)).outcome,'incomplete');
});
test('SmartRecruiters refuses changing totals and missing pages',async()=>{
 const board={...data,provider:'smartrecruiters'};
 assert.equal((await probe(board,async url=>url.endsWith('=0')?{content:[one],totalFound:2}:{content:[],totalFound:1})).outcome,'incomplete');
 assert.equal((await probe(board,async()=>({content:[one],totalFound:1}))).outcome,'complete');
});
test('freshness and size alerts',()=>{
 const checked=new Date(0).toISOString();
 assert.deepEqual(alerts({checked},0,1000),[]);
 assert.equal(alerts({checked,missing_heartbeat:true,missed_workday:1,stuck_runs:1},30e6,1e7).length,5);
});
