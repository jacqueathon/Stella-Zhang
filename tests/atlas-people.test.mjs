import test from 'node:test';
import assert from 'node:assert/strict';
import {handler,queryFor} from '../supabase/functions/atlas-people/handler.mjs';
import {budgetLabel} from '../dist/job-network.mjs';

async function check({action='search',quota='reserved',enabled=true,valid=true,kind='manager',response=200,empty=false}={}){
  const calls=[];
  const env=k=>({SUPABASE_URL:'https://local.test',SUPABASE_SERVICE_ROLE_KEY:'test-only',
    ATLAS_BRAVE_SEARCH_KEY:'fake',ATLAS_BRAVE_FREE_ONLY:enabled?'confirmed':''})[k];
  const req=new Request('https://local.test',{method:'POST',headers:{Authorization:'Bearer user'},
    body:JSON.stringify({company:'Zoox',team:'Operations',kind,member_id:'forged',action})});
  const res=await handler(req,env,async(url,options)=>{
    calls.push(url);
    if(url.endsWith('/user'))return Response.json({id:'verified',role:'authenticated'},{status:valid?200:401});
    if(url.includes('/rpc/')){
      const {member_id,operation,request_id}=JSON.parse(options.body);
      assert.equal(member_id,'verified');
      assert.ok(request_id);
      if(operation==='release')return Response.json({status:'released',remaining:5});
      if(operation==='success')return Response.json({status:'charged',remaining:4});
      assert.equal(operation,action==='search'?'start':'quota');
      return Response.json({status:quota,remaining:5});
    }
    assert.equal(options.redirect,'error');
    assert.equal(options.headers['X-Subscription-Token'],'fake');
    assert.match(new URL(url).searchParams.get('q'),/site:linkedin.com.*Zoox.*Operations/);
    const link={url:'https://www.linkedin.com/in/test?tracking=1',title:'Test',description:'Test'};
    return Response.json({web:{results:empty?[]:[link,link,{...link,url:'https://evil.example/in/test'}]}},{status:response});
  });
  assert.match(res.headers.get('Cache-Control'),/no-store/);
  return {calls,data:await res.json(),status:res.status};
}
test('unauthenticated, disabled, quota-only and exhausted requests never call Brave',async()=>{
  for(const opts of [{valid:false},{enabled:false},{kind:'invalid'},{kind:'alumni'},{action:'quota',quota:'ready'},{quota:'personal'},{quota:'pool'}]){
    const {calls}=await check(opts);
    assert.equal(calls.some(x=>x.includes('brave.com')),false);
  }
});
test('one attempt returns transient LinkedIn links only',async()=>{
  const {calls,data}=await check();
  assert.equal(calls.length,4);
  assert.deepEqual(data.results.map(x=>x.url),['https://www.linkedin.com/in/test']);
  assert.match(budgetLabel(data),/4 of 5/);
});
test('no retries after provider errors, free fallback stays available',async()=>{
  const {calls,data}=await check({response:429});
  assert.equal(calls.length,4);
  assert.equal(data.status,'unavailable');
  assert.equal(data.remaining,5);
  assert.match(budgetLabel({status:'pool'}),/shared/);
  assert.match(budgetLabel({status:'personal'}),/five/);
});

test('allowance stays in the shared notice when the pool runs out',()=>{
  assert.match(budgetLabel({status:'done',remaining:3,poolEmpty:true}),/shared/);
});
test('no valid profiles means no personal charge',async()=>{
  const {data}=await check({empty:true});
  assert.deepEqual(data.results,[]);
  assert.equal(data.remaining,5);
});
test('alumni query uses only the selected school and employer',()=>{
  const base={company:'Zoox',team:'NeverSendTeam',kind:'alumni'};
  for(const [university,expected] of [['USC','University of Southern California'],['UCLA','Los Angeles'],['IVC','Irvine Valley College'],['UC Irvine','UCI'],['Boston College','Boston College']]){
    const q=queryFor({...base,university});
    assert.ok(q.includes(expected)&&q.includes('Zoox'));
    assert.doesNotMatch(q,/NeverSendTeam/);
    if(university!=='UC Irvine')assert.doesNotMatch(q,/UC Irvine|UCI/);
  }
  for(const university of [undefined,{},'   ','@#','x'.repeat(121)])assert.equal(queryFor({...base,university}),'');
  assert.doesNotMatch(queryFor({...base,kind:'manager',university:'USC'}),/USC/);
});
test('a missing school returns before any shared or personal reservation',async()=>{
  const {status,calls}=await check({kind:'alumni'});
  assert.equal(status,400);
  assert.equal(calls.length,1);
  assert.ok(calls[0].endsWith('/user'));
});
test('weekly trial distinguishes the individual reset from the monthly pool',()=>{
  const data={status:'ready',remaining:5,reset:'2026-12-21'};
  assert.match(budgetLabel(data),/5 of 5 searches left this week.*Monday, 2026-12-21 UTC/);
  assert.match(budgetLabel({...data,remaining:0}),/this week.*2026-12-21 UTC/);
  assert.match(budgetLabel({...data,poolEmpty:true}),/shared monthly limit/);
  assert.match(budgetLabel({...data,status:'unavailable'}),/this week/);
});
