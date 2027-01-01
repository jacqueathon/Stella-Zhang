import test from 'node:test';
import assert from 'node:assert/strict';
import {roleBeta} from '../dist/job-beta.mjs';
import {readingBrief} from '../dist/job-reading.mjs';

function fixture(scope='role') {
  const calls=[];
  let active=true, enrolled=false;
  const client={rpc(name,args){
    calls.push([name,args]);
    return {abortSignal:async()=>{
      if(name==='z11_reading_consent')return {data:enrolled=args.p_enabled};
      assert.equal(name,'z11_role_beta');
      if(!args.p_listing_id)return {data:{owner:'example',available:true,enrolled}};
      return {data:{status:'approved',version:11,scope,owner_id:'example',
        listing_id:args.p_listing_id,description_sha256:args.p_description_sha256,
        context:'Advice for the role',question:'Why?',fit:'Unexpected profile text',
        reviewed_at:new Date().toISOString(),expires_at:new Date(Date.now()+90000).toISOString()}};
    }};
  }};
  return {beta:roleBeta(client,'example',()=>active),calls,logout(){active=false}};
}
test('opt-in, reuse, local matched skill, withdrawal and fresh re-enrolment',async()=>{
  const {beta,calls}=fixture();
  const read=()=>beta.read('id','private description');
  await beta.status();
  assert.equal(await read(),null);
  assert.equal(calls.length,1);
  await beta.set(true);
  const row=await read();
  assert.ok(row);
  assert.deepEqual(await read(),row);
  assert.equal(calls.length,3);
  const html=readingBrief(row,['SQL <test>']).html;
  assert.match(html,/SQL &lt;test&gt;/);
  assert.doesNotMatch(html,/Unexpected profile text/);
  assert.doesNotMatch(JSON.stringify(calls),/private description|SQL/);
  assert.doesNotMatch(readingBrief(row,[]).html,/fits you/);
  await beta.set(false);
  assert.equal(await read(),null);
  await beta.set(true);
  assert.ok(await read());
  assert.equal(calls.length,6);
});
test('account change blocks cached reads and consent changes',async()=>{
  const {beta,logout}=fixture();
  await beta.set(true);
  assert.ok(await beta.read('x','example'));
  logout();
  assert.equal(await beta.read('x','example'),null);
  await assert.rejects(beta.set(true));
});
test('the role reader cannot surface a personal reading',async()=>{
  const {beta}=fixture('personal');
  await beta.set(true);
  assert.equal(await beta.read('id','example'),null);
});
