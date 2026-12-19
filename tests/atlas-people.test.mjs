import test from 'node:test';
import assert from 'node:assert/strict';
import {handler} from '../supabase/functions/atlas-people/handler.mjs';
import {budgetLabel} from '../dist/job-network.mjs';

async function check({action='search',quota='reserved',enabled=true,valid=true,kind='manager',response=200}={}){
  const calls=[];
  const env=k=>({SUPABASE_URL:'https://local.test',SUPABASE_SERVICE_ROLE_KEY:'test-only',
    ATLAS_BRAVE_SEARCH_KEY:'fake',ATLAS_BRAVE_FREE_ONLY:enabled?'confirmed':''})[k];
  const req=new Request('https://local.test',{method:'POST',headers:{Authorization:'Bearer user'},
    body:JSON.stringify({company:'Zoox',team:'Operations',kind,member_id:'forged',action})});
  const res=await handler(req,env,async(url,options)=>{
    calls.push(url);
    if(url.endsWith('/user'))return Response.json({id:'verified',role:'authenticated'},{status:valid?200:401});
    if(url.includes('/rpc/')){
      assert.deepEqual(JSON.parse(options.body),{member_id:'verified',reserve:action==='search'});
      return Response.json({status:quota,remaining:4});
    }
    assert.equal(options.redirect,'error');
    assert.equal(options.headers['X-Subscription-Token'],'fake');
    assert.match(new URL(url).searchParams.get('q'),/site:linkedin.com.*Zoox.*Operations/);
    const link={url:'https://www.linkedin.com/in/test?tracking=1',title:'Test',description:'Test'};
    return Response.json({web:{results:[link,link,{...link,url:'https://evil.example/in/test'}]}},{status:response});
  });
  assert.match(res.headers.get('Cache-Control'),/no-store/);
  return {calls,data:await res.json(),status:res.status};
}
test('unauthenticated, disabled, quota-only and exhausted requests never call Brave',async()=>{
  for(const opts of [{valid:false},{enabled:false},{kind:'invalid'},{action:'quota',quota:'ready'},{quota:'personal'},{quota:'pool'}]){
    const {calls}=await check(opts);
    assert.equal(calls.some(x=>x.includes('brave.com')),false);
  }
});
test('one attempt returns transient LinkedIn links only',async()=>{
  const {calls,data}=await check();
  assert.equal(calls.length,3);
  assert.deepEqual(data.results.map(x=>x.url),['https://www.linkedin.com/in/test']);
  assert.match(budgetLabel(data),/4 of 5/);
});
test('no retries after provider errors, free fallback stays available',async()=>{
  const {calls,data}=await check({response:429});
  assert.equal(calls.length,3);
  assert.equal(data.status,'unavailable');
  assert.match(budgetLabel({status:'pool'}),/shared/);
  assert.match(budgetLabel({status:'personal'}),/five/);
});

import {searchCounter} from '../dist/job-network.mjs';
test('all categories show the same remaining allowance and distinguish a shared pause',()=>{
  assert.equal(searchCounter({status:'ready',remaining:5}),'5/5');
  assert.equal(searchCounter({status:'done',remaining:4}),'4/5');
  assert.equal(searchCounter({status:'personal',remaining:0}),'0/5');
  assert.equal(searchCounter({status:'done',remaining:3,poolEmpty:true}),'Paused');
  assert.equal(searchCounter({status:'disabled'}),'–');
});
