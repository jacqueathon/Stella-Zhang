import test from 'node:test';
import assert from 'node:assert/strict';
import {hydraIntel,briefMarkup} from '../dist/hydra-intel.mjs';
import {jobPath} from '../dist/job-path.mjs';
import {listing} from '../dist/job-feed.mjs';
import {researchPanel} from '../dist/career-research.mjs';

const now=Date.parse('2026-12-29T04:00Z');
const employer='Rocket Lab';
const fact={date:'2026-11-03',source_type:'Company announcement',fact:'A sample contract was announced.',
  url:'https://example.org/a?one=1&two=2'};
const sample={employer,hiring_at:new Date(now-60000).toISOString(),openings:16,
  departments:{unknown:5,engineering:6,finance:3,operations:1,legal:1},
  facts:[fact,{...fact,source_type:'SEC filing',url:'https://example.org/b',fact:'The timetable changed.'}],
  context:'These are separate projects.',question:'Which project would this role support?',
  hypothesis:'One project could need more testing.',alternative:'The posts could cover existing work.'};
const render=patch=>briefMarkup({...sample,...patch},employer,now);

test('shared live detail paths include the same collapsed pilot host, excluding the archive',()=>{
  const job={company:employer,title:'Marketing Analyst',id:'rocketlab:123',location:'Long Beach',
    url:'https://boards.greenhouse.io/rocketlab/jobs/123',skills:['sql'],checked:new Date(now).toISOString(),v:[]};
  const live=researchPanel({sources:[],jobs:[job],terms:{}},{roles:'Marketing Analyst',skills:['SQL']},now,true);
  for(const page of [live,listing({...job,employer}),listing({...job,employer,id:null,remoteText:'Remote'})]){
    assert.equal(page.split(hydraIntel(employer)).length,2);
    assert.match(page,/<hydra-intel hidden employer="Rocket Lab">/);
  }
  assert.doesNotMatch(jobPath(job,'','Archive'),/hydra-intel/);
});

test('only the ten exact identities qualify and the returned employer must match',()=>{
  for(const name of ['Action Property Management','Anduril Industries','DoorDash','Figma',
    'Hadrian','Reddit','Rocket Lab','Scale AI','SpaceX','True Anomaly'])assert.ok(hydraIntel(name));
  for(const name of ['Anduril','Rocket Lab USA','REDDIT','Unknown',null,'<img>'])assert.equal(hydraIntel(name),'');
  assert.equal(render({employer:'Figma'}),'');
  assert.equal(briefMarkup({...sample,employer:'Other'},'Other',now),'');
});

test('selected sources, question and balanced explanations are distinct from internal review',()=>{
  const html=render({review:'PRIVATE_REVIEW',timeline:['PRIVATE_TIMELINE'],updates:['PRIVATE_LEAD']});
  for(const v of [sample.context,sample.question,sample.hypothesis,sample.alternative,...sample.facts.map(f=>f.fact)])assert.ok(html.includes(v));
  assert.equal(html.match(/rel="noopener noreferrer"/g).length,2);
  assert.match(html,/one=1&amp;two=2/);
  assert.doesNotMatch(html,/PRIVATE_|<details open/);
  assert.ok(html.indexOf(fact.fact)<html.indexOf('The timetable changed.'));
});

test('one sourced update without a hypothesis remains useful',()=>{
  const html=render({hypothesis:null,alternative:null,facts:[fact]});
  assert.match(html,/A question for the team/);
  assert.doesNotMatch(html,/explanations|<ol>/);
  for(const patch of [{hypothesis:null},{alternative:null},{hypothesis:'  '},{alternative:{}}])assert.equal(render(patch),'');
});

test('title groups use counts and keep unclassified listings visible',()=>{
  const html=render();
  assert.match(html,/16 listings tracked/);
  assert.match(html,/engineering <b>6/);
  assert.match(html,/unclassified <b>5/);
  assert.doesNotMatch(html,/legal <b>/);
  assert.match(render({openings:1,departments:{sales:1}}),/1 listing tracked/);
  for(const patch of [{openings:17},{openings:0},{openings:'16'},{departments:null},
    {departments:{engineering:17,sales:-1}},{departments:{sales:'16'}}])assert.equal(render(patch),'');
});

test('missing, future, stale or partial evidence suppresses the whole card',()=>{
  for(const hiring_at of ['bad',null,new Date(now+1000).toISOString(),new Date(now-36*3600000).toISOString()]){
    assert.equal(render({hiring_at}),'');
  }
  for(const facts of [[],null,[null],[fact,fact],[...sample.facts,fact],[{...fact,date:'2026-02-30'}],
    [{...fact,date:'2027-01-01'}],[{...fact,source_type:'  '}],[{...fact,fact:null}]]){
    assert.equal(render({facts}),'');
  }
  assert.equal(render({question:null}),'');
  assert.equal(render({context:' '}),'');
});

test('data never becomes executable markup and unsafe sources suppress the brief',()=>{
  const html=render({question:'<script>doBadThings()</script>',context:'<img src=x>',
    facts:[{...fact,fact:'Some <b>text</b> & more',source_type:'<i>Source</i>'}]});
  assert.match(html,/Some &lt;b&gt;text&lt;\/b&gt; &amp; more/);
  assert.doesNotMatch(html,/<script|<img|<i>/);
  for(const url of ['javascript:alert(1)','http://example.org/a','https://user@example.org/x',
    '//example.org/a','https://example.org/x" onload="alert(1)','https://example.org/a\\b']){
    assert.equal(render({facts:[{...fact,url}]}),'');
  }
});
