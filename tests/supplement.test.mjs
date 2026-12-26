import test from 'node:test';
import assert from 'node:assert/strict';
import {renderSupplement} from '../dist/operations/forecasts/supplement.mjs';
test('empty results stay unknown',()=>{
  assert.match(renderSupplement({cells:[]}),/No additional/);
});
test('counts each priority gap once and isolates external strings',()=>{
  const data = {imported:'2026-12-26',cells:['Gap with a lead','Gap with a lead','Existing evidence','Outside priority group']
    .map((state,i)=>({employer:'<i>',state,q:'2023-'+['01','04','07','10'][i]+'-01',analytics:2,archive:0}))};
  const html = renderSupplement(data,(_,rows)=>{
    assert.equal(rows[3][1],'2023 Q4');
    assert.equal(rows[0][3],'—');
    return '';
  });
  assert.match(html,/2 missing employer-quarters with leads across 1 priority/);
  assert.doesNotMatch(html,/<i>/);
});
