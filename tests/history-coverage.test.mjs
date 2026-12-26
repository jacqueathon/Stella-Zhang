import test from 'node:test';
import assert from 'node:assert/strict';
import {coverage} from '../dist/operations/forecasts/coverage.mjs';
test('old responses degrade safely',()=>assert.match(coverage(null),/unavailable/));
test('scope and gaps remain independent',()=>{
 const html=coverage({quarters:2,first:'2022-01-01',last:'2022-04-01',
 firms:[{employer:'A',gaps:['2022 Q1'],scopes:{US:2}},{employer:'B',gaps:null},
 {employer:'C',gaps:['2022 Q1','2022 Q2']}]},(_,r)=>JSON.stringify(r));
 for(const s of ['1 with evidence','1 partial','1 without','50.00%','US · 2/2','All quarters','2022 Q2'])
   assert.ok(html.includes(s));
});
