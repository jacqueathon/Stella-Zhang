import test from 'node:test';
import assert from 'node:assert/strict';
import {estimate,renderRecovery} from '../dist/operations/forecasts/recovery.mjs';
const history = [1,4,5,2,1,4,5,2].map((v,i)=>[new Date(Date.UTC(2024,i*3,1)).toISOString().slice(0,10),v,0,v]);
const peers = Array(5).fill(history);
test('includes exact 25 percent increase at five adverts',()=>{
  assert.equal(estimate(history,peers,1,3),'92.86% · 2/2 · 5 peers');
  assert.match(estimate(history,peers,1,2),/^7.14%/);
});
test('no substitution across cohorts or missing quarters',()=>{
  assert.match(estimate(history,peers,2,1),/Missing/);
  assert.equal(estimate(history,peers.slice(1),1,1),'Below 5 peers');
  assert.equal(estimate(history.slice(4),peers,1,1),'No seasonal pair');
});
test('never bridges a missing calendar quarter',()=>{
  assert.equal(estimate(history.filter((_,i)=>i!==3),peers,1,1),'No seasonal pair');
});
test('only aggregate rows go through the escaped table renderer',()=>{
  const input = {companies:[{employer:'<tag>',production:2,quarters:history}],capacity:false,scans:1,finds:0};
  const html=renderRecovery(input,()=> 'table');
  assert.doesNotMatch(html,/<tag>/);
  assert.match(html,/Storage limit/);
});
