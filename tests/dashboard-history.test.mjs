import {insertGuide} from './guide-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {dashboardHistory,routeForHistory} from '../dist/dashboard-history.mjs';

function fixture(){
  const entries=[null];let at=0;
  return {entries, get state(){return entries[at];},replaceState(state){entries[at]=state;},pushState(state){entries.splice(++at,Infinity,state);},back(){return entries[--at];}};
}
test('dashboard navigation records home, section, then dossier; back restores the previous screens',()=>{
  const history=fixture(),route=dashboardHistory(history,'test-session');
  route.write({view:'home'},true);
  route.write({view:'network',networkTab:'events'});
  route.write({view:'network',networkTab:'events',dossierId:'event-1'});
  assert.equal(route.read(history.back()).dossierId,null);
  assert.equal(route.read(history.back()).view,'home');
  assert.equal(history.entries.length,3);
});
test('duplicates are not added, and closing replaces dossier state',()=>{
  const history=fixture(),route=dashboardHistory(history,'test-session');
  route.write({view:'network',networkTab:'events'},true);
  route.write({view:'network',networkTab:'events'});
  route.write({view:'network',networkTab:'events',dossierId:'event-1'});
  route.write({view:'network',networkTab:'events'},true);
  assert.equal(history.entries.length,2);
  assert.equal(route.read(history.state).dossierId,null);
});
test('new mount never restores another session or unrecognised route',()=>{
  const history=fixture(),route=dashboardHistory(history,'old');
  route.write({view:'network',networkTab:'events',dossierId:'private-event',answers:{q1:'a'},access_token:'no'},true);
  assert.equal(dashboardHistory(history,'new').read(history.state),null);
  assert.equal(route.read(null),null);
  assert.equal(routeForHistory({view:'settings'}),null);
  assert.deepEqual(Object.keys(history.state.route),['view','jobTab','networkTab','dossierId']);
});

// Exercise the actual signed-in dashboard entry and delegated navigation events,
// not just the standalone history helper. No production account or data.
test('signed-in mount restores sections and event dossier, while retaining both cloud-sync panels', async t=>{
  const eventsByTarget=new Map(), browserEvents=new Map(), stored=new Map();
  const app={innerHTML:'',insertAdjacentHTML:insertGuide}, main={innerHTML:'',classList:{toggle(){}}}, modal={open:false,addEventListener(){},querySelector(){return null},close(){this.open=false}};
  const document={
    querySelectorAll(){return []},removeEventListener(){},
    querySelector(selector){return ({'#app':app,'#main':main,'#modal':modal,'#account-panel':{}})[selector]??null},
    addEventListener(name,fn){eventsByTarget.set(name,[...(eventsByTarget.get(name)||[]),fn])},
  };
  const entries=[null];let at=0;
  const history={get state(){return entries[at]},replaceState(s){entries[at]=s},pushState(s){entries.splice(++at,Infinity,s)}};
  const window={history,scrollTo(){},removeEventListener(){},addEventListener(name,fn){browserEvents.set(name,[...(browserEvents.get(name)||[]),fn])}};
  const indexedDB={open(){const request={};queueMicrotask(()=>{
    request.result={transaction(){const tx={abort(){queueMicrotask(()=>tx.onabort?.())},objectStore:()=>({
      get(id){const read={};queueMicrotask(()=>{read.result=structuredClone(stored.get(id));read.onsuccess?.();tx.oncomplete?.()});return read},
      put(row,id){stored.set(id,structuredClone(row))}
    })};return tx}};request.onsuccess?.()
  });return request}};
  const globals={document,window,indexedDB,BroadcastChannel:undefined,
    localStorage:{getItem:()=>null,setItem(){}},navigator:{locks:{request:(_,fn)=>Promise.resolve().then(fn)}},
    fetch:async()=>({ok:false})};
  const descriptors=Object.fromEntries(Object.keys(globals).map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
  for(const [name,value] of Object.entries(globals))Object.defineProperty(globalThis,name,{configurable:true,value});
  t.after(()=>{for(const [k,d] of Object.entries(descriptors)){if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k]}});
  t.mock.timers.enable({apis:['setTimeout']});
  const dashboard=await import('../dist/app.mjs');
  const settle=async()=>{for(let i=0;i<20;i++)await new Promise(resolve=>setImmediate(resolve))};
  const click=async(action,data={})=>{const button={dataset:{action,...data},focus(){}};for(const fn of eventsByTarget.get('click')||[])await fn({composedPath:()=>[button],target:{closest:()=>button}});await settle()};
  const pop=async(direction)=>{at+=direction;for(const fn of browserEvents.get('popstate')||[])fn({state:history.state});await settle()};
  const progress=async()=>({revision:0}), career=async()=>null;
  try {
  await dashboard.mountCustomer('navigation-fixture',{display_name:'Test User',career_goal:'Analytics',skills:['SQL']},true,undefined,undefined,undefined,undefined,undefined,progress,career);
  await settle();
  assert.equal(history.state.route.view,'jobs');
  assert.match(main.innerHTML,/data-sync-panel/);
  assert.match(main.innerHTML,/data-career-vault-panel/);
  await click('nav',{view:'tasks'});
  assert.equal(history.state.route.view,'tasks');
  assert.equal(main.innerHTML.match(/data-action="export"/g)?.length,1);
  assert.doesNotMatch(main.innerHTML,/data-action="export-format"/);
  await click('nav',{view:'network'});
  await click('networktab',{tab:'events'});
  assert.equal(history.state.route.networkTab,'events');
  const id=main.innerHTML.match(/data-action="event-dossier" data-id="([^"]+)"/)?.[1];
  assert.ok(id,'public fixture event exists');
  await click('event-dossier',{id});
  assert.equal(history.state.route.dossierId,id);
  assert.match(main.innerHTML,/id="dossierTitle"/);
  const count=entries.length;
  await pop(-1);
  assert.equal(history.state.route.dossierId,null);
  assert.doesNotMatch(main.innerHTML,/id="dossierTitle"/);
  await pop(-1);
  assert.equal(history.state.route.networkTab,'people');
  await pop(-1);
  assert.equal(history.state.route.view,'tasks');
  assert.match(app.innerHTML,/data-section="tasks"/);
  await pop(1);await pop(1);await pop(1);
  assert.match(main.innerHTML,/id="dossierTitle"/);
  assert.equal(entries.length,count,'popstate must never add entries');
  assert.match(main.innerHTML,/data-career-vault-panel/);
  } finally {dashboard.clearResearch()}
});
