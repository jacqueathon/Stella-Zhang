import test from 'node:test';
import assert from 'node:assert/strict';
import {compare,trackerBody} from '../dist/operations/forecasts/ledger.mjs';
const a={company:'A',origin:'2026-10-01',target:'2027-01-01',eligible:'2027-04-15',
 probability:0.25,baseline:0.5,revisions:2,wave:null,status:'Locked'};
const render=rows=>trackerBody(rows,(_,v)=>JSON.stringify(v),String);
test('pending observations never enter a score',()=>{
 assert.deepEqual(compare([a]),[]);
 assert.match(render([a]),/2027-04-15/);
 assert.match(render([a]),/25.00%/);
 assert.match(render([a]),/2 later revisions/);
});
test('negative outcomes count and later revisions do not reweight them',()=>{
 assert.deepEqual(compare([{...a,wave:false},a]),[['1Q',1,1,0,'0.0625','0.2500']]);
});
test('lead times and forecasts stay separate',()=>{
 assert.deepEqual(compare([{...a,wave:true},{...a,origin:'2026-07-01',wave:false}]),
 [['1Q',1,1,1,'0.5625','0.2500'],['2Q',1,1,0,'0.0625','0.2500']]);
});
test('empty filters have no invented score',()=>assert.match(render([]),/No forecasts/));
