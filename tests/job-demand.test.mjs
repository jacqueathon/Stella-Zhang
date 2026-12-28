import test from 'node:test';
import assert from 'node:assert/strict';
import {listing} from '../dist/job-feed.mjs';
import {jobPath} from '../dist/job-path.mjs';
import {reportBody,opportunity,requestReport} from '../dist/job-demand.mjs';

const row={id:'abc',employer:'Company',title:'Analyst',url:'https://jobs.lever.co/company/abc'};
test('only identified feed jobs get a separate request control, hidden until available',()=>{
  const markup=listing(row,()=>'<button>Save job</button>');
  assert.match(markup,/Save job/);
  assert.match(markup,/z12-request" hidden/);
  assert.match(markup,/data-action="request-report"/);
  assert.doesNotMatch(listing({...row,id:null},()=>''),/request-report/);
  assert.doesNotMatch(jobPath({...row,reportSlot:'injected'}),/injected|request-report/);
});
test('only queue after a successful save in the same view',async()=>{
  const calls=[];
  const send=()=>calls.push('send');
  await requestReport(async()=>false,send);
  await assert.rejects(requestReport(async()=>{throw Error()},send));
  await requestReport(async()=>{calls.push('saved');return true},send);
  assert.deepEqual(calls,['saved','send']);
});
test('show a shared posting interpretation, escape model text and keep fallbacks',()=>{
  assert.match(opportunity('A','B','Manage inventory management',null,'').html,/inventory management/);
  const brief=opportunity('A','B','D',{context:'<img>',question:'Example?'},'');
  assert.match(brief.html,/&lt;img&gt;/);
  assert.equal(brief.ask,'Example?');
});
test('render only reviewed content, escape profile fields and expose cancellation',()=>{
  const report={fit:'<script>example</script>'};
  const held=reportBody({state:'review',report},'x');
  assert.doesNotMatch(held,/example/);
  assert.match(held,/report-remove/);
  assert.match(reportBody({state:'ready',report},'x'),/&lt;script&gt;/);
  assert.match(reportBody({state:'stale'},'x'),/expired/);
});
