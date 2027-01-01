import test from 'node:test';
import assert from 'node:assert/strict';
import {createReader,readingBrief,v11Enabled} from '../dist/job-reading.mjs';

function setup() {
  let time = Date.now(), active = true;
  const calls = [];
  const row = {version:11,status:'approved',owner_id:'owner',listing_id:'job',
    reviewed_at:new Date(time-1000).toISOString(), expires_at:new Date(time+600000).toISOString(),
    context:'<script>bad()</script>',question:'Which metric matters?'};
  const client = {rpc(name,params){
    calls.push({name,params});
    return {abortSignal:async()=>({data:{description_sha256:params.p_description_sha256,...row}})};
  }};
  const read=createReader(client,'owner',()=>active,()=>time);
  return {row,read,calls,client,advance:ms=>time+=ms,logout:()=>active=false};
}

test('off by default, cache only within this session and exact description',async()=>{
  assert.equal(v11Enabled,false);
  const {read,calls,advance,logout}=setup();
  const get=()=>read('job','private details');
  const [a,b]=await Promise.all([get(),get()]);
  assert.ok(a);assert.deepEqual(a,b);
  assert.equal(calls.length,1);
  assert.deepEqual(Object.keys(calls[0].params),['p_listing_id','p_description_sha256']);
  assert.match(calls[0].params.p_description_sha256,/^[a-f0-9]{64}$/);
  assert.ok(await read('job','revised'));
  assert.equal(calls.length,2);
  advance(300001);
  assert.ok(await get());
  assert.equal(calls.length,3);
  logout();
  assert.equal(await get(),null);
  assert.equal(calls.length,3);
});

test('fail closed for held, mismatched, stale and malformed responses',async()=>{
  for(const change of [{owner_id:'other'},{status:'held'},{version:10},{listing_id:'other'},
      {description_sha256:'old'},{expires_at:'2020-01-01'},{reviewed_at:'invalid'},
      {question:''},{context:' '},{fit:{}},{strategy:'x'.repeat(2201)}]){
    const {row,read}=setup();
    Object.assign(row,change);
    assert.equal(await read('job','description'),null);
  }
});

test('unavailable calls leave no cached failure and HTML is plain text',async()=>{
  const {client,read}=setup();
  const rpc=client.rpc;
  client.rpc=()=>{throw Error('offline')};
  assert.equal(await read('job','text'),null);
  client.rpc=rpc;
  const result=readingBrief(await read('job','text'));
  assert.match(result.html,/&lt;script&gt;/);
  assert.doesNotMatch(result.html,/<script>|fits you|strategise/);
  assert.equal(result.ask,'Which metric matters?');
});

test('never return a response after session invalidation',async()=>{
  const {client,read,logout}=setup();
  const rpc=client.rpc;
  client.rpc=(...args)=>{logout();return rpc(...args)};
  assert.equal(await read('job','text'),null);
});

test('a timeout leaves the next request free to retry',async()=>{
  const {client,read}=setup();
  const rpc=client.rpc;
  client.rpc=()=>({abortSignal:()=>new Promise(()=>{})});
  const keepAlive=setTimeout(()=>{},4000);
  try { assert.equal(await read('job','text'),null); }
  finally { clearTimeout(keepAlive); }
  client.rpc=rpc;
  assert.ok(await read('job','text'));
});

test('briefing stays available, replaces only approved sections and clears on sign-out',async t=>{
  const elements=new Map();
  globalThis.HTMLElement=class {};
  globalThis.customElements={get:key=>elements.get(key),define:(k,v)=>elements.set(k,v)};
  t.after(()=>{delete globalThis.HTMLElement;delete globalThis.customElements});
  const {configureJobContext}=await import('../dist/job-path.mjs');
  t.mock.method(globalThis,'fetch',async()=>({ok:false}));
  configureJobContext(async()=>null);
  const panel=Object.assign(new EventTarget(),{open:true,dataset:{job:'job'}});
  const slots={'[data-job-timeline]':{querySelector:()=>({querySelectorAll:()=>[]})}};
  const section={querySelector:key=>slots[key]??={}};
  const story=new (elements.get('z-job-context'))();
  Object.assign(story,{isConnected:true,closest:()=>section,querySelector:()=>null,
    hasAttribute:()=>false,getAttribute:()=> 'Example'});
  await story.load();
  story.setRole('Build dashboards',['SQL']);
  const original=story.innerHTML;
  let value=null;
  const toggle=async open=>{
    panel.open=open;
    panel.dispatchEvent(new Event('toggle'));
    await Promise.resolve();
  };
  story.watchReading(panel,async()=>value,new AbortController().signal);
  await Promise.resolve();
  assert.match(original,/Opportunity overview/);
  assert.equal(story.innerHTML,original);
  await toggle(false);
  value=await setup().read('job','Build dashboards');
  await toggle(true);
  assert.match(story.innerHTML,/Career reading/);
  assert.match(slots['[data-question]'].textContent,/Which metric/);
  // A later published overview wins even when the beta response came first.
  story.overview={context:'Published context',question:'Published question?'};
  story.draw();
  assert.match(story.innerHTML,/Published context/);
  assert.doesNotMatch(story.innerHTML,/Career reading/);
  assert.match(slots['[data-question]'].textContent,/Published question/);
  story.overview=null;
  story.draw();
  assert.match(story.innerHTML,/Career reading/);
  configureJobContext(null);
  assert.equal(story.innerHTML,original);
  assert.doesNotMatch(slots['[data-question]'].textContent,/Which metric/);
});
