import {test} from 'node:test';
import assert from 'node:assert/strict';
import {networkAIEnabled,contextFor,publicEvent,eventKey,sheet} from '../dist/network-plan.mjs';
import {researchedEvents} from '../dist/event-data.mjs';
import {buildDossier} from '../dist/event-dossier.mjs';
const profile={name:'Example Student',roles:['Marketing'],skills:['Data analytics'],email:'private@example.org'};
test('instant plans use dossier ranking and keep identity local',()=>{
  assert.equal(networkAIEnabled,true);
  for(const e of researchedEvents){
    const d=buildDossier(e,profile,{today:'2026-12-24'});
    const c=contextFor(d,profile);
    assert.deepEqual(c,{focus:'marketing',skill:'data',speaker:e.speakers?.findIndex(s=>s.name===d.speakers[0]?.name)??-1});
    assert.doesNotMatch(JSON.stringify([c,publicEvent(e)]),/Example Student|private@example/);
    assert.match(sheet(d,profile),/Prepare and follow up/);
  }
});
test('programme changes invalidate previous AI results',async()=>{
  const e=researchedEvents[0];
  assert.notEqual(await eventKey(e),await eventKey({...e,agenda:[{title:'New workshop'}]}));
});
test('pasted events and model text are escaped with a fallback for missing speakers',()=>{
  const d=buildDossier({...researchedEvents[0],title:'<script>bad()',sourceUrl:'javascript:void(0)',speakers:[]},profile);
  const page=sheet(d,profile,{note:'<img src=x>',question:'Who?'});
  assert.doesNotMatch(page,/<script|<img|javascript:/);
  assert.match(page,/No named speakers/);
});

test('each event needs fresh opt-in and only categories leave the page',async t=>{
  const {showPlan,closePlan}=await import('../dist/network-plan.mjs');
  const elements=()=>({children:[],append(...items){this.children.push(...items)},replaceChildren(){this.children=[]}});
  let opts;
  globalThis.document={body:elements(),createTextNode:s=>s,createElement:tag=>{
    if(tag!=='dialog')return elements();
    opts=elements();
    return {setAttribute(){},querySelectorAll:()=>[{},{}],querySelector:q=>q==='.hs-options'?opts:{},
      showModal(){this.open=true},close(){this.open=false},remove(){}};
  }};
  globalThis.confirm=()=>true;
  t.after(()=>{closePlan();delete globalThis.document;delete globalThis.confirm});
  const wait=async()=>{for(let i=0;i<100&&!opts.children.length;i++)await new Promise(r=>setTimeout(r,2));};
  for(const e of researchedEvents){
    const calls=[];
    showPlan(buildDossier(e,profile,{today:'2026-12-24'}),profile,async(action,params)=>{
      calls.push([action,params]);
      return action==='request'?{state:'pending',context:params}:{state:'available'};
    });
    await wait();
    const [label,button]=opts.children;
    const [box,notice]=label.children;
    assert.match(notice,/Jordan/);
    assert.ok(!box.checked && button.disabled);
    button.onclick();
    assert.deepEqual(calls.map(c=>c[0]),['read']);
    box.checked=true;box.onchange();button.onclick();await wait();
    assert.deepEqual(Object.keys(calls[1][1]).sort(),['consent','focus','key','skill','speaker']);
    assert.equal(calls[1][1].consent,'jordan-v1');
    opts.children[0].onclick();await wait();
    assert.deepEqual(calls.map(c=>c[0]),['read','request','delete']);
    assert.ok(!opts.children[0].children[0].checked);
  }
});
