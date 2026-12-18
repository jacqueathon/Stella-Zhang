import {test} from 'node:test';
import assert from 'node:assert/strict';
import {jobDetail} from '../dist/job-detail.mjs';
import {listing} from '../dist/job-feed.mjs';

test('details are optional, escaped and matched against the current profile only',()=>{
  const data={description:'<script>x</script>',facts:{skills:['sql','tableau'],sponsorship:'No visa sponsorship.'}};
  const html=jobDetail(data,['SQL']);
  assert.match(html,/Also in your profile.*SQL/s);
  assert.match(html,/Other skills mentioned.*Tableau/s);
  assert.match(html,/No visa sponsorship/);
  assert.doesNotMatch(html,/<script>|AI-selected|[0-9]+%/);
  assert.doesNotMatch(jobDetail(data),/Also in your profile/);
  assert.match(listing({id:'123',url:'https://jobs.lever.co/a/1',employer:'A'}),/data-job="123"/);
});
test('AI excerpts are rendered as text and missing terms remain unknown',()=>{
  const html=jobDetail({description:'Test',analysis:{responsibilities:['<img onerror=test>']}});
  assert.match(html,/AI-selected/);
  assert.match(html,/No explicit terms detected/);
  assert.doesNotMatch(html,/<img/);
});
test('partial collector data keeps the original description readable and deduplicates evidence',()=>{
  const data={description:'Test description',facts:{skills:['sql',null],pay:' $30 per hour '},
    analysis:{skills:['SQL',{}],pay:['$30 per hour',false],qualifications:[null]}};
  const html=jobDetail(data,'SQL');
  assert.equal(html.match(/\$30 per hour/g).length,1);
  assert.match(html,/Also in your profile.*SQL/s);
  assert.match(html,/Test description/);
  assert.doesNotMatch(html,/\[object Object\]|false|null/);
  assert.match(jobDetail({...data,facts:null}),/Test description/);
});
