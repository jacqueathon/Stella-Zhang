import test from 'node:test';
import assert from 'node:assert/strict';
import {indexHistory,historyContent} from '../dist/h1b.mjs';
const year = {employer:'Example',fy:2025,approvals:4,new_employment:1};
test('approval total includes new employment and annual details',()=>{
  const index=indexHistory({data:[year,{...year,fy:2024,approvals:2}]});
  const html=historyContent(index,'EXAMPLE');
  assert.match(html,/6 approvals · 2 for new employment/);
  assert.match(html,/FY2024 · 2 approvals/);
  assert.match(html,/do not confirm sponsorship/);
  assert.match(historyContent(index,'Example Fund'),/No regional match/);
  assert.doesNotMatch(historyContent(index,'<img>'),/<img>/);
});
test('other approvals, unmatched and unavailable are distinct',()=>{
  const index=indexHistory({data:[{...year,new_employment:0}]});
  assert.match(historyContent(index,'Example'),/4 approvals · 0 for new employment/);
  assert.match(historyContent(null,'Example'),/unavailable/);
  assert.throws(()=>indexHistory({data:[]}));
  assert.throws(()=>indexHistory({data:[year,year]}));
  assert.throws(()=>indexHistory({data:[{...year,new_employment:10}]}));
  assert.throws(()=>indexHistory({data:[year],error:true}));
});
