import test from 'node:test';
import assert from 'node:assert/strict';
import {employersMatching} from '../dist/company-insights.mjs';
import {listingMix} from '../dist/hydra-intel.mjs';

test('employer search preserves featured order and exact server identities',()=>{
  const names=['Rocket Lab','Acme & Co.','Laboratory North','Röcket Lab'];
  assert.deepEqual(employersMatching(names,'  '),names);
  assert.deepEqual(employersMatching(names,'  LAB  '),['Rocket Lab','Laboratory North','Röcket Lab']);
  assert.deepEqual(employersMatching(names,'& co.'),['Acme & Co.']);
  assert.deepEqual(employersMatching(names,'unlisted'),[]);
});

test('hiring bars use the total listings, including unknown titles, as the denominator',()=>{
  const mix=listingMix({engineering:44,marketing:4,sales:15,logistics:5,design:12,unknown:20},100);
  assert.deepEqual(mix.map(x=>[x.name,x.value]),[
    ['engineering',44],['sales',15],['design',12],['Other functions',9],['unclassified',20]]);
  assert.deepEqual(mix.map(x=>x.percent),[44,15,12,9,20]);
  assert.deepEqual(listingMix({unknown:0},0),[]);
  assert.deepEqual(listingMix({unknown:4},4),[{name:'unclassified',value:4,percent:100}]);
  assert.equal(listingMix({a:1,b:3},4)[0].percent,75);
});
