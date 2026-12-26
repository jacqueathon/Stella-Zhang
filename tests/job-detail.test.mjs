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
  assert.doesNotMatch(html,/AI-selected|Selected excerpts/);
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

test('full descriptions separate headings, subheadings, inline fields and explicit bullets',()=>{
  const description = [
    'In this role, you will:', 'Strategic Leadership & Team Culture',
    '• Coach teammates', '- Plan shifts', 'Qualifications', 'Education: BS or equivalent',
    'Perks and Benefits:', 'Pet Insurance', 'USD 49 – 58 per hour'
  ].join('\r\n');
  const html = jobDetail({description});
  assert.doesNotMatch(html,/Collected description/);
  assert.ok(html.includes('<h4>Full Job Description</h4><h5>In this role, you will:</h5>'));
  assert.ok(html.includes('<h6>Strategic Leadership &amp; Team Culture</h6>'));
  assert.ok(html.includes('<ul><li>Coach teammates</li><li>Plan shifts</li></ul><h5>Qualifications</h5>'));
  assert.ok(html.includes('<strong>Education:</strong> BS or equivalent'));
  assert.ok(html.includes('<p>Pet Insurance</p><p>USD 49 – 58 per hour</p>'));
});

test('description formatting escapes employer content in every block',()=>{
  const description = '## <script>\n### Build & Test\n- <img>\nShift: <svg>\nhttps://example.com';
  const html = jobDetail({description});
  assert.ok(html.includes('<h5>&lt;script&gt;</h5><h6>Build &amp; Test</h6>'));
  assert.ok(html.includes('<li>&lt;img&gt;</li>'));
  assert.ok(html.includes('<strong>Shift:</strong> &lt;svg&gt;'));
  assert.ok(html.includes('<p>https://example.com</p>'));
});

test('field review isolates export requirements and hides held keyword fallbacks',()=>{
  const html=jobDetail({description:'Source',facts:{pay:'$5B valuation',sponsorship:'false match'},
    analysis:{skills:['SQL','Python'],pay:[],sponsorship:[]},
    review_fields:['pay'],export_requirements:['ITAR <img>']},['SQL']);
  assert.match(html,/Under review/);
  assert.match(html,/No verified sponsorship information/);
  assert.match(html,/Export control requirements<\/h4><p>ITAR &lt;img&gt;/);
  assert.match(html,/Also in your profile.*SQL/s);
  assert.doesNotMatch(html,/valuation|false match|<img>/);
});
