import {test} from 'node:test';
import assert from 'node:assert/strict';
import {networkAIEnabled,contextFor,publicEvent,eventKey,sheet} from '../dist/network-plan.mjs';
import {researchedEvents} from '../dist/event-data.mjs';
import {buildDossier} from '../dist/event-dossier.mjs';
const profile={name:'Example Student',roles:['Marketing'],skills:['Data analytics'],email:'private@example.org'};
test('instant plans use dossier ranking and keep identity local',()=>{
  assert.equal(networkAIEnabled,false);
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
