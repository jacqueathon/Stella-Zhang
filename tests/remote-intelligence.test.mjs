import {test} from 'node:test';
import assert from 'node:assert/strict';
import {listing} from '../dist/job-feed.mjs';
import {directoryPeople,prioritise} from '../dist/priority-directory.mjs';

test('remote job details are escaped and never request a regional ID',()=>{
  const html=listing({employer:'OpenX',title:'Ops',location:'US',url:'https://jobs.lever.co/openx/1',remoteText:'<script>hello</script>'});
  assert.match(html,/&lt;script&gt;/);
  assert.doesNotMatch(html,/data-job=|<script>/);
});
test('alumni credit requires matching identity and university',()=>{
  const person={id:'net-decd536fdcccb41f499d8c90',name:'Sherry Main',company:'University of California, Irvine',
    title:'Vice Chancellor',topic:'Leadership',source_url:'https://uci.edu/about/leadership.php',school:'',checked_on:'2026-12-24'};
  const matched=(row,university)=>prioritise(directoryPeople([],[row]),{university})[0].priority.reasons.some(x=>x.startsWith('Education'));
  assert.ok(matched(person,'UCI'));
  assert.ok(!matched(person,'UCLA'));
  assert.ok(!matched({...person,name:'Someone Else'},'UCI'));
});
