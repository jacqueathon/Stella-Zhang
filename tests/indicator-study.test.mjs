import test from 'node:test';
import assert from 'node:assert/strict';
import {analyse,renderStudy} from '../dist/operations/forecasts/study.mjs';
const signals=[['A','contracts','2024-01-01',100,'a'],['A','contracts','2025-01-01',110,'a']];
const ads=[['A','2025-01-01',5],['A','2025-04-01',7]];
const base={signals,ads,cutoff:'2025-07-01'};
test('year-on-year threshold and following quarter',()=>{
 const {pairs}=analyse(base);
 assert.equal(pairs.length,1);
 assert.ok(pairs[0].high&&pairs[0].up);
});
test('scope shifts and non-positive bases cannot signal growth',()=>{
 for(const [n,id] of [[100,'b'],[0,'a'],[-2,'a']]){
  assert.equal(analyse({...base,signals:[['A','contracts','2024-01-01',n,id],signals[1]]}).pairs.length,0);
 }
});
test('never fills missing evidence or borrows from another firm',()=>{
 for(const records of [ads.slice(1),[ads[0],['B','2025-04-01',9]],[ads[0],['A','2025-07-01',3]]]){
  assert.equal(analyse({...base,ads:records}).pairs.length,0);
 }
});
test('in-progress outcomes are excluded',()=>assert.equal(analyse({...base,cutoff:'2025-04-01'}).pairs.length,0));
test('fail closed on duplicate observations',()=>assert.throws(()=>analyse({...base,signals:signals.concat(signals)})));
test('tables have evidence and denominators',()=>{
 const html=renderStudy(base,(_,rows)=>JSON.stringify(rows));
 assert.match(html,/1 of 1/);
 assert.match(html,/10.00%/);
 assert.match(html,/No pairs/);
});
test('watch needs two distinct recent company indicators',()=>{
 const both=signals.concat(signals.map(r=>[r[0],'revenue',...r.slice(2)]));
 assert.equal(analyse({...base,signals:both}).watch.length,0);
 assert.equal(analyse({...base,cutoff:'2025-04-01'}).watch.length,0);
 assert.equal(analyse({...base,signals:both,cutoff:'2025-04-01'}).watch.length,1);
 assert.equal(analyse({...base,signals:both.map(r=>['06037',...r.slice(1)]),cutoff:'2025-04-01'}).watch.length,0);
});
